import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import multer from "multer";
import { del, put } from "@vercel/blob";
import { UPLOAD_DIR } from "./db.js";
import { HttpError } from "./errors.js";

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "image/avif": ".avif",
};

/** Finds the Vercel Blob token, whatever prefix the Vercel integration gave it. */
function findBlobToken(): string | null {
  const env = process.env;
  if (env.BLOB_READ_WRITE_TOKEN) return env.BLOB_READ_WRITE_TOKEN;
  for (const [key, value] of Object.entries(env)) {
    if (key.endsWith("_READ_WRITE_TOKEN") && value?.startsWith("vercel_blob_rw_")) return value;
  }
  return null;
}

const blobToken = findBlobToken();
const onVercel = Boolean(process.env.VERCEL);
/** Photos go to Vercel Blob when it is connected, otherwise to the data folder on disk. */
export const uploadsOnDisk = !blobToken && !onVercel;

/** Vercel refuses request bodies over 4.5 MB, so keep uploads under that there. */
const MAX_MB = onVercel ? 4 : 20;

function fileName(mimetype: string): string {
  return `${Date.now().toString(36)}-${crypto.randomBytes(6).toString("hex")}${IMAGE_TYPES[mimetype] ?? ".img"}`;
}

export const upload = multer({
  storage: uploadsOnDisk
    ? multer.diskStorage({
        destination: (_req, _file, cb) => {
          fs.mkdirSync(UPLOAD_DIR, { recursive: true });
          cb(null, UPLOAD_DIR);
        },
        filename: (_req, file, cb) => cb(null, fileName(file.mimetype)),
      })
    : multer.memoryStorage(),
  limits: { fileSize: MAX_MB * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (IMAGE_TYPES[file.mimetype]) cb(null, true);
    else cb(new HttpError(400, "Only JPG, PNG, WebP, GIF or AVIF images can be uploaded."));
  },
});

export const UPLOAD_TOO_LARGE = `That image is too large (${MAX_MB} MB max).`;

/** Stores an uploaded image for good and returns the address to show it from. */
export async function keepUpload(file: Express.Multer.File): Promise<string> {
  if (uploadsOnDisk) return `/uploads/${file.filename}`;
  if (!blobToken) {
    throw new HttpError(
      503,
      "Photo uploads need Vercel Blob. In Vercel, open this project's Storage tab, create a Blob store with public access, connect it, then redeploy.",
    );
  }
  try {
    const blob = await put(`kma/${fileName(file.mimetype)}`, file.buffer, {
      access: "public",
      contentType: file.mimetype,
      token: blobToken,
    });
    return blob.url;
  } catch (err) {
    console.error("Vercel Blob upload failed:", err);
    const text = err instanceof Error ? err.message : "";
    throw new HttpError(
      502,
      /private/i.test(text)
        ? "Your Vercel Blob store is private, so photos in it can't be shown on the website. Create a Blob store with public access and connect it instead."
        : "The photo could not be stored. Please try again.",
    );
  }
}

/** Deletes an uploaded image. Sample pictures and unknown addresses are left alone. */
export async function removeUpload(src: string | null | undefined): Promise<void> {
  if (!src) return;
  try {
    if (src.startsWith("/uploads/")) {
      const file = path.join(UPLOAD_DIR, path.basename(src));
      await fs.promises.rm(file, { force: true });
    } else if (blobToken && /^https:\/\/[^/]+\.blob\.vercel-storage\.com\//.test(src)) {
      await del(src, { token: blobToken });
    }
  } catch (err) {
    console.error("Could not delete an old upload:", err);
  }
}
