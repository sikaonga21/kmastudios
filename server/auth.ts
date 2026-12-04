import crypto from "node:crypto";
import type { RequestHandler } from "express";
import { db, hashPassword, save } from "./db.js";

const SESSION_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

function sign(payload: string): string {
  return crypto.createHmac("sha256", db.auth.secret).update(payload).digest("base64url");
}

export function issueToken(): string {
  const payload = Buffer.from(
    JSON.stringify({ exp: Date.now() + SESSION_MS, v: db.auth.tokenVersion }),
  ).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

function verifyToken(token: string): boolean {
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;
  const expected = Buffer.from(sign(payload));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as { exp: number; v: number };
    return data.exp > Date.now() && data.v === db.auth.tokenVersion;
  } catch {
    return false;
  }
}

export function verifyPassword(password: string): boolean {
  const given = Buffer.from(hashPassword(password, db.auth.salt), "hex");
  const stored = Buffer.from(db.auth.passwordHash, "hex");
  return given.length === stored.length && crypto.timingSafeEqual(given, stored);
}

export async function setPassword(password: string): Promise<void> {
  const salt = crypto.randomBytes(16).toString("hex");
  db.auth.salt = salt;
  db.auth.passwordHash = hashPassword(password, salt);
  db.auth.usingDefaultPassword = false;
  db.auth.tokenVersion += 1;
  await save();
}

export const requireAdmin: RequestHandler = (req, res, next) => {
  const header = req.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token || !verifyToken(token)) {
    res.status(401).json({ error: "Please sign in again." });
    return;
  }
  next();
};

/** Small in-memory limiter: blocks a key after too many hits in a window. */
export function createLimiter(max: number, windowMs: number) {
  const hits = new Map<string, { count: number; resetAt: number }>();
  return {
    /** Returns true when the key is over the limit. */
    hit(key: string): boolean {
      const now = Date.now();
      const entry = hits.get(key);
      if (!entry || entry.resetAt < now) {
        hits.set(key, { count: 1, resetAt: now + windowMs });
        return false;
      }
      entry.count += 1;
      return entry.count > max;
    },
    /** Takes back one hit, for a request that failed through no fault of the visitor. */
    refund(key: string) {
      const entry = hits.get(key);
      if (entry && entry.count > 0) entry.count -= 1;
    },
    reset(key: string) {
      hits.delete(key);
    },
  };
}
