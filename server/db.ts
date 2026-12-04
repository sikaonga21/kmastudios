import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import type { BlockedDate, Booking, Category, Photo, StudioSettings } from "../shared/types";
import { guessIcon, isCategoryIcon } from "../shared/icons";
import { createDefaultSettings, createSeedCategoriesAndPhotos, DEFAULT_CATEGORIES } from "./seed";

export interface AuthState {
  salt: string;
  passwordHash: string;
  usingDefaultPassword: boolean;
  /** Signs admin session tokens. */
  secret: string;
  /** Bumped on password change so older sessions stop working. */
  tokenVersion: number;
}

export interface Database {
  version: 1;
  settings: StudioSettings;
  categories: Category[];
  photos: Photo[];
  bookings: Booking[];
  blockedDates: BlockedDate[];
  auth: AuthState;
}

export const DATA_DIR = path.resolve(process.env.DATA_DIR ?? path.join(process.cwd(), "data"));
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
const DB_FILE = path.join(DATA_DIR, "db.json");

export const DEFAULT_ADMIN_PASSWORD = "kmastudios";

export function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function createAuth(): AuthState {
  const salt = crypto.randomBytes(16).toString("hex");
  const fromEnv = process.env.ADMIN_PASSWORD?.trim();
  const password = fromEnv || DEFAULT_ADMIN_PASSWORD;
  return {
    salt,
    passwordHash: hashPassword(password, salt),
    usingDefaultPassword: !fromEnv,
    secret: crypto.randomBytes(32).toString("hex"),
    tokenVersion: 1,
  };
}

function createDatabase(): Database {
  const { categories, photos } = createSeedCategoriesAndPhotos();
  return {
    version: 1,
    settings: createDefaultSettings(),
    categories,
    photos,
    bookings: [],
    blockedDates: [],
    auth: createAuth(),
  };
}

function load(): Database {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    const stored = JSON.parse(fs.readFileSync(DB_FILE, "utf8")) as Partial<Database>;
    // Fill in anything a newer version of the site added.
    const fresh = createDatabase();
    const db = {
      ...fresh,
      ...stored,
      settings: { ...fresh.settings, ...stored.settings },
      auth: stored.auth ?? fresh.auth,
    } as Database;
    // Categories saved before icons existed get a matching icon.
    let upgraded = false;
    for (const category of db.categories) {
      if (!isCategoryIcon(category.icon)) {
        category.icon = DEFAULT_CATEGORIES.find((d) => d.slug === category.slug)?.icon ?? guessIcon(category.name);
        upgraded = true;
      }
    }
    if (upgraded) fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
    return db;
  }
  const db = createDatabase();
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
  return db;
}

export const db: Database = load();

let queue: Promise<void> = Promise.resolve();

/** Writes the database to disk. Writes are queued so they never overlap. */
export function save(): Promise<void> {
  const snapshot = JSON.stringify(db, null, 2);
  queue = queue
    .then(async () => {
      const tmp = `${DB_FILE}.tmp`;
      await fs.promises.writeFile(tmp, snapshot);
      try {
        await fs.promises.rename(tmp, DB_FILE);
      } catch {
        // Windows can refuse the rename while another program reads the file.
        await fs.promises.writeFile(DB_FILE, snapshot);
        await fs.promises.rm(tmp, { force: true });
      }
    })
    .catch((err) => console.error("Could not save the database:", err));
  return queue;
}

/** Deletes an uploaded file that is no longer used. */
export async function removeUpload(src: string | null | undefined): Promise<void> {
  if (!src || !src.startsWith("/uploads/")) return;
  const file = path.join(UPLOAD_DIR, path.basename(src));
  await fs.promises.rm(file, { force: true });
}
