import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import type { RequestHandler } from "express";
import type { BlockedDate, Booking, Category, Photo, PhotoComment, StudioSettings } from "../shared/types.js";
import { guessIcon, isCategoryIcon } from "../shared/icons.js";
import { HttpError, STORAGE_NOT_CONNECTED } from "./errors.js";
import { createDefaultSettings, createSeedCategoriesAndPhotos, DEFAULT_CATEGORIES } from "./seed.js";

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
  /** For each photo id, the hashed ids of the browsers that liked it. */
  likes: Record<string, string[]>;
  comments: StoredComment[];
  auth: AuthState;
}

export interface StoredComment extends PhotoComment {
  /** Hashed id of the browser that wrote it. Never sent back to anyone. */
  visitor: string;
}

export const DATA_DIR = path.resolve(process.env.DATA_DIR ?? path.join(process.cwd(), "data"));
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");
export const DEFAULT_ADMIN_PASSWORD = "kmastudios";

export function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString("hex");
}

function createAuth(): AuthState {
  const salt = crypto.randomBytes(16).toString("hex");
  const fromEnv = process.env.ADMIN_PASSWORD?.trim();
  return {
    salt,
    passwordHash: hashPassword(fromEnv || DEFAULT_ADMIN_PASSWORD, salt),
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
    likes: {},
    comments: [],
    auth: createAuth(),
  };
}

/** Fills in anything newer versions of the site added to a saved database. */
function upgrade(stored: Partial<Database>): { doc: Database; changed: boolean } {
  // Runs on every request when the data lives in Redis, so only build what is missing.
  const seed = stored.categories && stored.photos ? null : createSeedCategoriesAndPhotos();
  const doc: Database = {
    version: 1,
    settings: { ...createDefaultSettings(), ...stored.settings },
    categories: stored.categories ?? seed!.categories,
    photos: stored.photos ?? seed!.photos,
    bookings: stored.bookings ?? [],
    blockedDates: stored.blockedDates ?? [],
    likes: stored.likes ?? {},
    comments: stored.comments ?? [],
    auth: stored.auth ?? createAuth(),
  };
  let changed = !stored.auth || Boolean(seed);
  for (const category of doc.categories) {
    if (!isCategoryIcon(category.icon)) {
      category.icon = DEFAULT_CATEGORIES.find((d) => d.slug === category.slug)?.icon ?? guessIcon(category.name);
      changed = true;
    }
  }
  return { doc, changed };
}

/* ------------------------------------------------------------------ stores */

interface Snapshot {
  doc: Database;
  version: string;
}

interface Store {
  kind: "file" | "redis" | "memory";
  writable: boolean;
  load(): Promise<Snapshot>;
  write(snapshot: Snapshot): Promise<void>;
}

/** On a computer or server with a disk: one JSON file, kept in memory. */
function fileStore(dir: string): Store {
  const file = path.join(dir, "db.json");
  let shared: Snapshot | null = null;
  let queue: Promise<void> = Promise.resolve();

  async function writeFile(text: string) {
    const tmp = `${file}.tmp`;
    await fs.promises.writeFile(tmp, text);
    try {
      await fs.promises.rename(tmp, file);
    } catch {
      // Windows can refuse the rename while another program reads the file.
      await fs.promises.writeFile(file, text);
      await fs.promises.rm(tmp, { force: true });
    }
  }

  return {
    kind: "file",
    writable: true,
    async load() {
      if (!shared) {
        fs.mkdirSync(dir, { recursive: true });
        let doc: Database;
        let changed = true;
        if (fs.existsSync(file)) ({ doc, changed } = upgrade(JSON.parse(fs.readFileSync(file, "utf8"))));
        else doc = createDatabase();
        if (changed) fs.writeFileSync(file, JSON.stringify(doc, null, 2));
        shared = { doc, version: "file" };
      }
      return shared;
    },
    write(snapshot) {
      const text = JSON.stringify(snapshot.doc, null, 2);
      // Writes are queued so they never overlap.
      queue = queue.then(() => writeFile(text)).catch((err) => console.error("Could not save the database:", err));
      return queue;
    },
  };
}

/**
 * On Vercel: the whole database is one value in Upstash Redis. Every request
 * reads it fresh, and a save only succeeds if nobody else saved in between.
 */
function redisStore(url: string, token: string): Store {
  const DOC = "kma:db";
  const REV = "kma:rev";
  const SAVE_IF_UNCHANGED = `if (redis.call('GET', KEYS[2]) or '0') ~= ARGV[1] then return -1 end
redis.call('SET', KEYS[1], ARGV[2])
return redis.call('INCR', KEYS[2])`;

  async function call<T>(command: unknown[]): Promise<T> {
    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify(command),
      });
    } catch {
      throw new HttpError(503, "Can't reach the database right now. Please try again in a moment.");
    }
    const data = (await res.json().catch(() => ({}))) as { result?: T; error?: string };
    if (!res.ok || data.error) {
      console.error("Upstash error:", res.status, data.error);
      throw new HttpError(503, "The database refused the request. Please try again in a moment.");
    }
    return data.result as T;
  }

  async function saveIfUnchanged(doc: Database, expected: string): Promise<string | null> {
    const result = await call<number>(["EVAL", SAVE_IF_UNCHANGED, "2", DOC, REV, expected, JSON.stringify(doc)]);
    return result === -1 ? null : String(result);
  }

  async function load(): Promise<Snapshot> {
    const [text, rev] = await call<[string | null, string | null]>(["MGET", DOC, REV]);
    if (!text) {
      // First visit ever: create the starting database.
      const doc = createDatabase();
      const version = await saveIfUnchanged(doc, rev ?? "0");
      return version ? { doc, version } : load();
    }
    const { doc, changed } = upgrade(JSON.parse(text));
    let version = rev ?? "0";
    if (changed) version = (await saveIfUnchanged(doc, version)) ?? version;
    return { doc, version };
  }

  return {
    kind: "redis",
    writable: true,
    load,
    async write(snapshot) {
      const version = await saveIfUnchanged(snapshot.doc, snapshot.version);
      if (!version) {
        // Nothing was saved, so the browser can safely send the same request again.
        throw new HttpError(409, "Someone else changed the site at the same moment. Please try again.", { retry: true });
      }
      snapshot.version = version;
    },
  };
}

/** On Vercel before storage is connected: sample data that can be viewed but not changed. */
function memoryStore(): Store {
  const snapshot: Snapshot = { doc: createDatabase(), version: "memory" };
  return {
    kind: "memory",
    writable: false,
    async load() {
      return snapshot;
    },
    async write() {
      throw new HttpError(503, STORAGE_NOT_CONNECTED);
    },
  };
}

/** Finds Upstash REST credentials, whatever prefix the Vercel integration gave them. */
function findRedis(): { url: string; token: string } | null {
  const env = process.env;
  if (env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN) {
    return { url: env.UPSTASH_REDIS_REST_URL, token: env.UPSTASH_REDIS_REST_TOKEN };
  }
  for (const key of Object.keys(env)) {
    if (!key.endsWith("_REST_API_URL")) continue;
    const token = env[`${key.slice(0, -"_REST_API_URL".length)}_REST_API_TOKEN`];
    if (env[key] && token) return { url: env[key], token };
  }
  return null;
}

function pickStore(): Store {
  const redis = findRedis();
  if (redis) return redisStore(redis.url, redis.token);
  if (process.env.VERCEL) return memoryStore();
  return fileStore(DATA_DIR);
}

export const store = pickStore();

/* ---------------------------------------------------- per-request access */

const context = new AsyncLocalStorage<Snapshot>();
let fallback: Snapshot | null = null;

function current(): Snapshot {
  const snapshot = context.getStore() ?? fallback;
  if (!snapshot) throw new Error("The database was used outside a request.");
  return snapshot;
}

/**
 * The database for the request being handled. Reading or changing
 * `db.something` goes to that request's copy.
 */
export const db = new Proxy({} as Database, {
  get: (_target, key) => Reflect.get(current().doc, key),
  set: (_target, key, value) => Reflect.set(current().doc, key, value),
});

/** Loads the database at startup (local server). */
export async function openDatabase(): Promise<Database> {
  const snapshot = await store.load();
  if (store.kind !== "redis") fallback = snapshot;
  return snapshot.doc;
}

/** Loads the database for each request that needs it. */
export const withDatabase: RequestHandler = (_req, res, next) => {
  store.load().then((snapshot) => {
    res.locals.snapshot = snapshot;
    context.run(snapshot, next);
  }, next);
};

/** Picks the request's database back up after middleware (like uploads) that loses track of it. */
export const reenterDatabase: RequestHandler = (_req, res, next) => {
  context.run(res.locals.snapshot as Snapshot, next);
};

/** Saves the request's changes. */
export function save(): Promise<void> {
  return store.write(current());
}
