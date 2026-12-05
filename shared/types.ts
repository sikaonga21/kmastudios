// Types shared by the website (src/) and the API server (server/).
import type { CategoryIcon } from "./icons.js";

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  icon: CategoryIcon;
  coverPhotoId: string | null;
  visible: boolean;
  order: number;
  /** Two colours used for sample tiles and empty covers. */
  tones: [string, string];
}

export interface Photo {
  id: string;
  categoryId: string;
  src: string;
  title: string;
  width: number;
  height: number;
  /** Sample tiles shipped with the site, to be replaced with real work. */
  sample: boolean;
  createdAt: string;
}

export interface PhotoComment {
  id: string;
  photoId: string;
  name: string;
  text: string;
  createdAt: string;
}

/** A comment as the person viewing the photo sees it. */
export interface PublicComment extends PhotoComment {
  /** Written from this browser, so it can be deleted from here. */
  mine: boolean;
}

/** Likes and comments under one photo, for the visitor asking. */
export interface PhotoSocial {
  likes: number;
  liked: boolean;
  /** Oldest first. */
  comments: PublicComment[];
}

export interface CommentInput {
  name: string;
  text: string;
  /** Honeypot: real people leave this empty. */
  website?: string;
}

export interface AdminEngagement {
  /** Newest first. */
  comments: PhotoComment[];
  /** Like counts by photo id, only for photos with at least one like. */
  likes: Record<string, number>;
}

export type BookingStatus = "pending" | "confirmed" | "declined" | "cancelled";
export type PaymentStatus = "unpaid" | "deposit" | "paid";

export interface Booking {
  id: string;
  ref: string;
  name: string;
  phone: string;
  email: string;
  categoryId: string;
  /** YYYY-MM-DD */
  date: string;
  time: string;
  location: string;
  people: string;
  notes: string;
  status: BookingStatus;
  payment: PaymentStatus;
  createdAt: string;
}

export interface BookingInput {
  name: string;
  phone: string;
  email: string;
  categoryId: string;
  date: string;
  time: string;
  location: string;
  people: string;
  notes: string;
  /** Honeypot: real people leave this empty. */
  website?: string;
}

export interface PaymentMethod {
  id: string;
  kind: "mobile" | "bank";
  provider: string;
  accountName: string;
  number: string;
  note: string;
  color: string;
}

export interface StudioSettings {
  name: string;
  tagline: string;
  location: string;
  travelNote: string;
  services: string[];
  phone: string;
  /** Digits only, international format, e.g. 260963980042 */
  whatsapp: string;
  email: string;
  instagram: string;
  facebook: string;
  tiktok: string;
  logoSrc: string | null;
  /** Confirmed shoots per day before a date shows as fully booked. 0 = no automatic limit. */
  dailyCapacity: number;
  depositNote: string;
  paymentMethods: PaymentMethod[];
}

export interface BlockedDate {
  date: string;
  note: string;
}

export interface SiteData {
  settings: StudioSettings;
  categories: Category[];
  photos: Photo[];
}

export type DayStatus = "available" | "limited" | "full";

export interface PublicAvailability {
  today: string;
  /** Only dates that are not plain "available" are listed. */
  days: Record<string, Exclude<DayStatus, "available">>;
}

export interface AdminDay {
  confirmed: number;
  pending: number;
  blocked: BlockedDate | null;
  status: DayStatus;
}

export interface AdminAvailability {
  today: string;
  capacity: number;
  days: Record<string, AdminDay>;
}

export interface AdminSession {
  usingDefaultPassword: boolean;
}
