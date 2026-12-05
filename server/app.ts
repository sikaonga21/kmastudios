import express, { type NextFunction, type Request, type Response } from "express";
import multer from "multer";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { db, reenterDatabase, save, store, UPLOAD_DIR, withDatabase, type StoredComment } from "./db.js";
import { createLimiter, issueToken, requireAdmin, setPassword, verifyPassword } from "./auth.js";
import { HttpError, STORAGE_NOT_CONNECTED } from "./errors.js";
import { keepUpload, removeUpload, upload, UPLOAD_TOO_LARGE, uploadsOnDisk } from "./uploads.js";
import { renderPlaceholder } from "./placeholder.js";
import { addDays, eachDay, isValidDate, todayInZambia } from "./dates.js";
import { newId } from "./seed.js";
import { guessIcon, isCategoryIcon } from "../shared/icons.js";
import type {
  AdminAvailability,
  AdminDay,
  AdminEngagement,
  AdminSession,
  Booking,
  BookingInput,
  BookingStatus,
  Category,
  DayStatus,
  PaymentMethod,
  PaymentStatus,
  Photo,
  PhotoComment,
  PhotoSocial,
  PublicAvailability,
  PublicComment,
  SiteData,
} from "../shared/types.js";

export const app = express();
app.disable("x-powered-by");
// Behind Vercel or another proxy, read the visitor's real address for rate limits.
if (process.env.TRUST_PROXY || process.env.VERCEL) app.set("trust proxy", 1);
app.use((_req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "SAMEORIGIN",
  });
  next();
});
app.use(express.json({ limit: "1mb" }));

/* ------------------------------------------------------------------ helpers */

type Body = Record<string, unknown>;

function body(req: Request): Body {
  return req.body && typeof req.body === "object" ? (req.body as Body) : {};
}

function str(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/&/g, " ")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "category"
  );
}

function uniqueSlug(name: string, exceptId?: string): string {
  const base = slugify(name);
  let slug = base;
  for (let i = 2; db.categories.some((c) => c.slug === slug && c.id !== exceptId); i++) slug = `${base}-${i}`;
  return slug;
}

const TONE_PAIRS: [string, string][] = [
  ["#F3E7D3", "#C9A46A"],
  ["#D7DDE6", "#2B3A55"],
  ["#F2C1C8", "#8E2C48"],
  ["#CFE3C4", "#4F7A3A"],
  ["#E4D7F5", "#7A4FA0"],
  ["#FFE2B8", "#C77B12"],
];

function pickTones(name: string): [string, string] {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TONE_PAIRS[h % TONE_PAIRS.length];
}

function sortedCategories(): Category[] {
  return [...db.categories].sort((a, b) => a.order - b.order);
}

function sortedPhotos(): Photo[] {
  return [...db.photos].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function findCategory(id: string): Category {
  const category = db.categories.find((c) => c.id === id);
  if (!category) throw new HttpError(404, "That category no longer exists.");
  return category;
}

function findPhoto(id: string): Photo {
  const photo = db.photos.find((p) => p.id === id);
  if (!photo) throw new HttpError(404, "That photo no longer exists.");
  return photo;
}

function findBooking(id: string): Booking {
  const booking = db.bookings.find((b) => b.id === id);
  if (!booking) throw new HttpError(404, "That booking no longer exists.");
  return booking;
}

/** A photo visitors can see, meaning its category isn't hidden. */
function findPublicPhoto(id: string): Photo {
  const photo = db.photos.find((p) => p.id === id);
  if (!photo || !db.categories.some((c) => c.id === photo.categoryId && c.visible))
    throw new HttpError(404, "That photo is no longer on the site.");
  return photo;
}

/** Drops the likes and comments of photos that were deleted. */
function forgetPhotos(ids: Set<string>) {
  for (const id of ids) delete db.likes[id];
  db.comments = db.comments.filter((c) => !ids.has(c.photoId));
}

const REF_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function makeRef(): string {
  for (;;) {
    let ref = "KMA-";
    for (let i = 0; i < 5; i++) ref += REF_CHARS[crypto.randomInt(REF_CHARS.length)];
    if (!db.bookings.some((b) => b.ref === ref)) return ref;
  }
}

/* ------------------------------------------------------------- availability */

function availabilityFor(days: string[]): Record<string, AdminDay> {
  const wanted = new Set(days);
  const counts = new Map<string, { confirmed: number; pending: number }>();
  for (const b of db.bookings) {
    if (!wanted.has(b.date)) continue;
    const c = counts.get(b.date) ?? { confirmed: 0, pending: 0 };
    if (b.status === "confirmed") c.confirmed++;
    else if (b.status === "pending") c.pending++;
    counts.set(b.date, c);
  }
  const blocked = new Map(db.blockedDates.map((d) => [d.date, d]));
  const capacity = db.settings.dailyCapacity;
  const result: Record<string, AdminDay> = {};
  for (const day of days) {
    const { confirmed, pending } = counts.get(day) ?? { confirmed: 0, pending: 0 };
    const block = blocked.get(day) ?? null;
    let status: DayStatus = "available";
    if (block || (capacity > 0 && confirmed >= capacity)) status = "full";
    else if (capacity > 1 && confirmed === capacity - 1) status = "limited";
    result[day] = { confirmed, pending, blocked: block, status };
  }
  return result;
}

function rangeFrom(req: Request): string[] {
  const { from, to } = req.query;
  if (!isValidDate(from) || !isValidDate(to) || from > to) throw new HttpError(400, "Choose a valid date range.");
  return eachDay(from, to);
}

/* ------------------------------------------------- routes without the data */

app.get("/api/placeholder/:slug/:file", (req, res) => {
  const slug = String(req.params.slug).slice(0, 60);
  const index = String(req.params.file).replace(/\.svg$/, "").slice(0, 10);
  const width = clamp(Math.round(Number(req.query.w)) || 600, 100, 1600);
  const height = clamp(Math.round(Number(req.query.h)) || 800, 100, 2400);
  res
    .type("image/svg+xml")
    .set("Cache-Control", "public, max-age=86400, s-maxage=2592000")
    .send(renderPlaceholder(slug, index, width, height));
});

if (uploadsOnDisk) app.use("/uploads", express.static(UPLOAD_DIR, { maxAge: "30d", immutable: true }));

// Every other API request works on the saved data.
app.use("/api", withDatabase);

/* ------------------------------------------------------------ public routes */

app.get("/api/site", (_req, res) => {
  const categories = sortedCategories().filter((c) => c.visible);
  const visible = new Set(categories.map((c) => c.id));
  const data: SiteData = {
    settings: db.settings,
    categories,
    photos: sortedPhotos().filter((p) => visible.has(p.categoryId)),
  };
  res.json(data);
});

app.get("/api/availability", (req, res) => {
  const out: PublicAvailability = { today: todayInZambia(), days: {} };
  for (const [day, info] of Object.entries(availabilityFor(rangeFrom(req)))) {
    if (info.status !== "available") out.days[day] = info.status;
  }
  res.json(out);
});

function validateBooking(input: Body): Omit<BookingInput, "website"> {
  const name = str(input.name, 80);
  const phone = str(input.phone, 30);
  const email = str(input.email, 120);
  const categoryId = str(input.categoryId, 64);
  const date = str(input.date, 10);
  const time = str(input.time, 40);
  const location = str(input.location, 160);
  const people = str(input.people, 40);
  const notes = str(input.notes, 1500);

  if (name.length < 2) throw new HttpError(400, "Please enter your name.");
  if (!/^\+?[\d\s()-]+$/.test(phone) || phone.replace(/\D/g, "").length < 9)
    throw new HttpError(400, "Please enter a valid phone number.");
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    throw new HttpError(400, "Please enter a valid email address, or leave it empty.");
  if (!db.categories.some((c) => c.id === categoryId && c.visible))
    throw new HttpError(400, "Please choose the type of shoot.");
  if (!isValidDate(date)) throw new HttpError(400, "Please choose a date.");
  const today = todayInZambia();
  if (date < today) throw new HttpError(400, "That date has already passed. Please choose another.");
  if (date > addDays(today, 730)) throw new HttpError(400, "We take bookings up to two years ahead.");
  if (location.length < 2) throw new HttpError(400, "Please tell us where the shoot will be.");

  return { name, phone, email, categoryId, date, time, location, people, notes };
}

const bookingLimiter = createLimiter(10, 60 * 60 * 1000);

app.post("/api/bookings", async (req, res) => {
  if (!store.writable) throw new HttpError(503, STORAGE_NOT_CONNECTED);
  const input = body(req);
  // Bots fill the hidden "website" field. Pretend it worked and store nothing.
  if (str(input.website, 200)) {
    res.status(201).json({ ref: makeRef() });
    return;
  }
  const visitor = req.ip ?? "unknown";
  if (bookingLimiter.hit(visitor))
    throw new HttpError(429, "Too many booking requests. Please call or WhatsApp us instead.");

  const clean = validateBooking(input);
  if (availabilityFor([clean.date])[clean.date].status === "full")
    throw new HttpError(409, "Sorry, that date is fully booked. Please choose another date.", { full: true });

  const booking: Booking = {
    id: newId(),
    ref: makeRef(),
    ...clean,
    status: "pending",
    payment: "unpaid",
    createdAt: new Date().toISOString(),
  };
  db.bookings.push(booking);
  try {
    await save();
  } catch (err) {
    // The website sends the booking again after a clash; don't count it twice.
    if (err instanceof HttpError && err.extra.retry) bookingLimiter.refund(visitor);
    throw err;
  }
  res.status(201).json({ ref: booking.ref });
});

/* ---------------------------------------------------- likes and comments */

const COMMENTS_PER_PHOTO = 300;

/**
 * Each browser makes up a random id and sends it as X-Visitor. Only a short hash
 * of it is stored, so the saved data can't be used to act as that visitor.
 */
function visitorKey(req: Request): string | null {
  const raw = (req.get("x-visitor") ?? "").trim();
  if (!/^[A-Za-z0-9-]{16,64}$/.test(raw)) return null;
  return crypto.createHash("sha256").update(raw).digest("base64url").slice(0, 16);
}

function requireVisitor(req: Request): string {
  const key = visitorKey(req);
  if (!key) throw new HttpError(400, "Please reload the page and try again.");
  return key;
}

function withoutVisitor({ visitor: _visitor, ...comment }: StoredComment): PhotoComment {
  return comment;
}

function publicComment(comment: StoredComment, visitor: string | null): PublicComment {
  return { ...withoutVisitor(comment), mine: visitor !== null && comment.visitor === visitor };
}

app.get("/api/photos/:id/social", (req, res) => {
  const photo = findPublicPhoto(req.params.id);
  const visitor = visitorKey(req);
  const likes = db.likes[photo.id] ?? [];
  const out: PhotoSocial = {
    likes: likes.length,
    liked: visitor !== null && likes.includes(visitor),
    comments: db.comments.filter((c) => c.photoId === photo.id).map((c) => publicComment(c, visitor)),
  };
  res.json(out);
});

const likeLimiter = createLimiter(300, 10 * 60 * 1000);

/** Sets whether this visitor likes the photo. Sending the same value twice changes nothing. */
app.put("/api/photos/:id/like", async (req, res) => {
  if (!store.writable) throw new HttpError(503, STORAGE_NOT_CONNECTED);
  const photo = findPublicPhoto(req.params.id);
  const visitor = requireVisitor(req);
  const { liked } = body(req);
  if (typeof liked !== "boolean") throw new HttpError(400, "Say whether you like the photo.");

  const list = db.likes[photo.id] ?? [];
  if (list.includes(visitor) !== liked) {
    const ip = req.ip ?? "unknown";
    if (likeLimiter.hit(ip)) throw new HttpError(429, "Slow down a little, then try again.");
    const next = liked ? [...list, visitor] : list.filter((v) => v !== visitor);
    if (next.length) db.likes[photo.id] = next;
    else delete db.likes[photo.id];
    try {
      await save();
    } catch (err) {
      if (err instanceof HttpError && err.extra.retry) likeLimiter.refund(ip);
      throw err;
    }
  }
  res.json({ likes: db.likes[photo.id]?.length ?? 0, liked });
});

const commentLimiter = createLimiter(20, 10 * 60 * 1000);

app.post("/api/photos/:id/comments", async (req, res) => {
  if (!store.writable) throw new HttpError(503, STORAGE_NOT_CONNECTED);
  const photo = findPublicPhoto(req.params.id);
  const visitor = requireVisitor(req);
  const input = body(req);
  const name = str(input.name, 40);
  const text = str(input.text, 500)
    .replace(/\r\n?/g, "\n")
    .replace(/\n{3,}/g, "\n\n");

  const comment: StoredComment = {
    id: newId(),
    photoId: photo.id,
    name,
    text,
    createdAt: new Date().toISOString(),
    visitor,
  };
  // Bots fill the hidden "website" field. Pretend it worked and store nothing.
  if (str(input.website, 200)) {
    res.status(201).json(publicComment(comment, visitor));
    return;
  }

  const ip = req.ip ?? "unknown";
  if (commentLimiter.hit(ip)) throw new HttpError(429, "You're commenting very quickly. Please wait a few minutes.");
  if (!name) throw new HttpError(400, "Please add your name.");
  if (!text) throw new HttpError(400, "Write your comment first.");
  if (/https?:\/\/|www\./i.test(text)) throw new HttpError(400, "Please leave links out of comments.");
  if (db.comments.filter((c) => c.photoId === photo.id).length >= COMMENTS_PER_PHOTO)
    throw new HttpError(409, "This photo can't take any more comments.");

  db.comments.push(comment);
  try {
    await save();
  } catch (err) {
    // The website sends the comment again after a clash; don't count it twice.
    if (err instanceof HttpError && err.extra.retry) commentLimiter.refund(ip);
    throw err;
  }
  res.status(201).json(publicComment(comment, visitor));
});

/** Visitors can delete comments written from their own browser. */
app.delete("/api/photos/:id/comments/:commentId", async (req, res) => {
  if (!store.writable) throw new HttpError(503, STORAGE_NOT_CONNECTED);
  const visitor = requireVisitor(req);
  const comment = db.comments.find((c) => c.id === req.params.commentId && c.photoId === req.params.id);
  if (comment) {
    if (comment.visitor !== visitor) throw new HttpError(403, "You can only delete your own comments.");
    db.comments = db.comments.filter((c) => c.id !== comment.id);
    await save();
  }
  res.json({ ok: true });
});

/* ------------------------------------------------------------- admin routes */

const loginLimiter = createLimiter(8, 15 * 60 * 1000);

app.post("/api/admin/login", (req, res) => {
  if (!store.writable) throw new HttpError(503, STORAGE_NOT_CONNECTED);
  const key = req.ip ?? "unknown";
  if (loginLimiter.hit(key)) throw new HttpError(429, "Too many attempts. Wait 15 minutes and try again.");
  const password = str(body(req).password, 200);
  if (!password || !verifyPassword(password)) throw new HttpError(401, "That password is not right.");
  loginLimiter.reset(key);
  res.json({ token: issueToken() });
});

app.use("/api/admin", requireAdmin);

app.get("/api/admin/me", (_req, res) => {
  const session: AdminSession = { usingDefaultPassword: db.auth.usingDefaultPassword };
  res.json(session);
});

app.post("/api/admin/password", async (req, res) => {
  const { current, next } = body(req);
  if (!verifyPassword(str(current, 200))) throw new HttpError(400, "Your current password is not right.");
  const fresh = str(next, 200);
  if (fresh.length < 8) throw new HttpError(400, "Use at least 8 characters for the new password.");
  await setPassword(fresh);
  res.json({ token: issueToken() });
});

app.get("/api/admin/site", (_req, res) => {
  const data: SiteData = { settings: db.settings, categories: sortedCategories(), photos: sortedPhotos() };
  res.json(data);
});

function cleanPaymentMethod(raw: unknown): PaymentMethod {
  const m = (raw && typeof raw === "object" ? raw : {}) as Body;
  const color = typeof m.color === "string" && /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : "#0E1E45";
  return {
    id: str(m.id, 64) || newId(),
    kind: m.kind === "bank" ? "bank" : "mobile",
    provider: str(m.provider, 60),
    accountName: str(m.accountName, 80),
    number: str(m.number, 40),
    note: str(m.note, 80),
    color,
  };
}

app.put("/api/admin/settings", async (req, res) => {
  const input = body(req);
  const s = db.settings;
  const textFields = [
    "name", "tagline", "location", "travelNote", "phone", "email", "instagram", "facebook", "tiktok",
  ] as const;
  for (const key of textFields) if (key in input) s[key] = str(input[key], 200);
  if ("depositNote" in input) s.depositNote = str(input.depositNote, 1000);
  if ("whatsapp" in input) s.whatsapp = str(input.whatsapp, 30).replace(/\D/g, "");
  if (Array.isArray(input.services)) {
    s.services = input.services.map((x) => str(x, 40)).filter(Boolean).slice(0, 12);
  }
  if ("dailyCapacity" in input) {
    const n = Math.floor(Number(input.dailyCapacity));
    if (!Number.isFinite(n) || n < 0 || n > 50) throw new HttpError(400, "Shoots per day must be between 0 and 50.");
    s.dailyCapacity = n;
  }
  if (Array.isArray(input.paymentMethods)) {
    s.paymentMethods = input.paymentMethods
      .slice(0, 12)
      .map(cleanPaymentMethod)
      .filter((m) => m.provider && m.number);
  }
  if (!s.name) s.name = "KMA Studios";
  await save();
  res.json(s);
});

/** Refuses uploads before reading the file when nothing could be saved anyway. */
function writableStore(_req: Request, _res: Response, next: NextFunction) {
  next(store.writable ? undefined : new HttpError(503, STORAGE_NOT_CONNECTED));
}

app.post("/api/admin/logo", writableStore, upload.single("file"), reenterDatabase, async (req, res) => {
  if (!req.file) throw new HttpError(400, "Choose an image file.");
  const old = db.settings.logoSrc;
  const src = await keepUpload(req.file);
  db.settings.logoSrc = src;
  try {
    await save();
  } catch (err) {
    await removeUpload(src);
    throw err;
  }
  await removeUpload(old);
  res.json(db.settings);
});

app.delete("/api/admin/logo", async (_req, res) => {
  const old = db.settings.logoSrc;
  db.settings.logoSrc = null;
  await save();
  await removeUpload(old);
  res.json(db.settings);
});

app.post("/api/admin/categories", async (req, res) => {
  const input = body(req);
  const name = str(input.name, 60);
  if (!name) throw new HttpError(400, "Give the category a name.");
  const category: Category = {
    id: newId(),
    name,
    slug: uniqueSlug(name),
    description: str(input.description, 300),
    icon: isCategoryIcon(input.icon) ? input.icon : guessIcon(name),
    coverPhotoId: null,
    visible: true,
    order: db.categories.reduce((max, c) => Math.max(max, c.order + 1), 0),
    tones: pickTones(name),
  };
  db.categories.push(category);
  await save();
  res.status(201).json(category);
});

app.put("/api/admin/categories/order", async (req, res) => {
  const ids = body(req).ids;
  if (!Array.isArray(ids)) throw new HttpError(400, "Send the categories in their new order.");
  ids.forEach((id, index) => {
    const category = db.categories.find((c) => c.id === id);
    if (category) category.order = index;
  });
  await save();
  res.json(sortedCategories());
});

app.patch("/api/admin/categories/:id", async (req, res) => {
  const category = findCategory(req.params.id);
  const input = body(req);
  if ("name" in input) {
    const name = str(input.name, 60);
    if (!name) throw new HttpError(400, "The category needs a name.");
    if (name !== category.name) {
      category.name = name;
      category.slug = uniqueSlug(name, category.id);
    }
  }
  if ("description" in input) category.description = str(input.description, 300);
  if ("icon" in input) {
    if (!isCategoryIcon(input.icon)) throw new HttpError(400, "Choose one of the icons in the list.");
    category.icon = input.icon;
  }
  if ("visible" in input) category.visible = Boolean(input.visible);
  if ("coverPhotoId" in input) {
    if (input.coverPhotoId === null) category.coverPhotoId = null;
    else {
      const photo = db.photos.find((p) => p.id === input.coverPhotoId && p.categoryId === category.id);
      if (!photo) throw new HttpError(400, "That photo is not in this category.");
      category.coverPhotoId = photo.id;
    }
  }
  await save();
  res.json(category);
});

app.delete("/api/admin/categories/:id", async (req, res) => {
  const category = findCategory(req.params.id);
  const photos = db.photos.filter((p) => p.categoryId === category.id);
  db.photos = db.photos.filter((p) => p.categoryId !== category.id);
  db.categories = db.categories.filter((c) => c.id !== category.id);
  forgetPhotos(new Set(photos.map((p) => p.id)));
  await save();
  await Promise.all(photos.map((p) => removeUpload(p.src)));
  res.json({ ok: true });
});

app.post("/api/admin/photos", writableStore, upload.single("file"), reenterDatabase, async (req, res) => {
  if (!req.file) throw new HttpError(400, "Choose an image file.");
  const input = body(req);
  const category = db.categories.find((c) => c.id === str(input.categoryId, 64));
  if (!category) {
    if (uploadsOnDisk) await removeUpload(`/uploads/${req.file.filename}`);
    throw new HttpError(400, "Choose a category for the photo.");
  }
  const src = await keepUpload(req.file);
  const photo: Photo = {
    id: newId(),
    categoryId: category.id,
    src,
    title: str(input.title, 120),
    width: clamp(Math.round(Number(input.width)) || 800, 1, 20000),
    height: clamp(Math.round(Number(input.height)) || 1000, 1, 20000),
    sample: false,
    createdAt: new Date().toISOString(),
  };
  db.photos.push(photo);
  try {
    await save();
  } catch (err) {
    await removeUpload(src);
    throw err;
  }
  res.status(201).json(photo);
});

app.post("/api/admin/photos/remove-samples", async (_req, res) => {
  const samples = new Set(db.photos.filter((p) => p.sample).map((p) => p.id));
  db.photos = db.photos.filter((p) => !samples.has(p.id));
  for (const c of db.categories) if (c.coverPhotoId && samples.has(c.coverPhotoId)) c.coverPhotoId = null;
  forgetPhotos(samples);
  await save();
  res.json({ removed: samples.size });
});

app.patch("/api/admin/photos/:id", async (req, res) => {
  const photo = findPhoto(req.params.id);
  const input = body(req);
  if ("title" in input) photo.title = str(input.title, 120);
  if ("categoryId" in input) {
    const target = findCategory(str(input.categoryId, 64));
    if (target.id !== photo.categoryId) {
      const old = db.categories.find((c) => c.id === photo.categoryId);
      if (old?.coverPhotoId === photo.id) old.coverPhotoId = null;
      photo.categoryId = target.id;
    }
  }
  await save();
  res.json(photo);
});

app.delete("/api/admin/photos/:id", async (req, res) => {
  const photo = findPhoto(req.params.id);
  db.photos = db.photos.filter((p) => p.id !== photo.id);
  for (const c of db.categories) if (c.coverPhotoId === photo.id) c.coverPhotoId = null;
  forgetPhotos(new Set([photo.id]));
  await save();
  await removeUpload(photo.src);
  res.json({ ok: true });
});

app.get("/api/admin/engagement", (_req, res) => {
  const likes: Record<string, number> = {};
  for (const [id, list] of Object.entries(db.likes)) if (list.length) likes[id] = list.length;
  const out: AdminEngagement = { comments: db.comments.map(withoutVisitor).reverse(), likes };
  res.json(out);
});

app.delete("/api/admin/comments/:id", async (req, res) => {
  db.comments = db.comments.filter((c) => c.id !== req.params.id);
  await save();
  res.json({ ok: true });
});

app.get("/api/admin/bookings", (_req, res) => {
  res.json([...db.bookings].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)));
});

const STATUSES: BookingStatus[] = ["pending", "confirmed", "declined", "cancelled"];
const PAYMENTS: PaymentStatus[] = ["unpaid", "deposit", "paid"];

app.patch("/api/admin/bookings/:id", async (req, res) => {
  const booking = findBooking(req.params.id);
  const input = body(req);
  if ("status" in input) {
    const status = input.status as BookingStatus;
    if (!STATUSES.includes(status)) throw new HttpError(400, "Unknown booking status.");
    if (status === "confirmed" && booking.status !== "confirmed" && !input.force) {
      const day = availabilityFor([booking.date])[booking.date];
      const capacity = db.settings.dailyCapacity;
      if (day.blocked)
        throw new HttpError(409, "This date is marked as fully booked. Confirm this booking anyway?", { needsForce: true });
      if (capacity > 0 && day.confirmed >= capacity)
        throw new HttpError(
          409,
          `This date already has ${day.confirmed} confirmed shoot${day.confirmed === 1 ? "" : "s"}, which is your daily limit. Confirm anyway?`,
          { needsForce: true },
        );
    }
    booking.status = status;
  }
  if ("payment" in input) {
    const payment = input.payment as PaymentStatus;
    if (!PAYMENTS.includes(payment)) throw new HttpError(400, "Unknown payment status.");
    booking.payment = payment;
  }
  await save();
  res.json(booking);
});

app.delete("/api/admin/bookings/:id", async (req, res) => {
  const booking = findBooking(req.params.id);
  db.bookings = db.bookings.filter((b) => b.id !== booking.id);
  await save();
  res.json({ ok: true });
});

app.get("/api/admin/availability", (req, res) => {
  const out: AdminAvailability = {
    today: todayInZambia(),
    capacity: db.settings.dailyCapacity,
    days: availabilityFor(rangeFrom(req)),
  };
  res.json(out);
});

app.put("/api/admin/blocked/:date", async (req, res) => {
  const { date } = req.params;
  if (!isValidDate(date)) throw new HttpError(400, "That is not a valid date.");
  const note = str(body(req).note, 200);
  const existing = db.blockedDates.find((d) => d.date === date);
  if (existing) existing.note = note;
  else db.blockedDates.push({ date, note });
  await save();
  res.json({ date, note });
});

app.delete("/api/admin/blocked/:date", async (req, res) => {
  db.blockedDates = db.blockedDates.filter((d) => d.date !== req.params.date);
  await save();
  res.json({ ok: true });
});

app.use("/api", (_req, res) => {
  res.status(404).json({ error: "Not found." });
});

/* -------------------------------------------- built website (production) */

// On Vercel the built pages are served directly, without this server.
const DIST = path.resolve(process.cwd(), "dist");
if (!process.env.VERCEL && fs.existsSync(path.join(DIST, "index.html"))) {
  app.use("/assets", express.static(path.join(DIST, "assets"), { maxAge: "1y", immutable: true }));
  app.use(express.static(DIST, { index: false, maxAge: "1h" }));
  app.use((req, res, next) => {
    if (req.method !== "GET" || req.path.startsWith("/uploads/")) return next();
    res.sendFile(path.join(DIST, "index.html"));
  });
}

/* ----------------------------------------------------------------- errors */

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message, ...err.extra });
    return;
  }
  if (err instanceof multer.MulterError) {
    res.status(400).json({
      error: err.code === "LIMIT_FILE_SIZE" ? UPLOAD_TOO_LARGE : err.message,
    });
    return;
  }
  if (err instanceof SyntaxError) {
    res.status(400).json({ error: "The request could not be read." });
    return;
  }
  console.error(err);
  res.status(500).json({ error: "Something went wrong on our side. Please try again." });
});
