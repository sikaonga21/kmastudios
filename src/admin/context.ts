import { createContext, useContext, type Dispatch, type SetStateAction } from "react";
import type { Booking, SiteData } from "../../shared/types";

export interface AdminState {
  site: SiteData;
  bookings: Booking[];
  setBookings: Dispatch<SetStateAction<Booking[] | null>>;
  /** Reloads categories, photos and settings for the panel and the public site. */
  reloadSite: () => Promise<void>;
  reloadBookings: () => Promise<void>;
  passwordChanged: () => void;
}

export const AdminContext = createContext<AdminState | null>(null);

export function useAdmin(): AdminState {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error("useAdmin must be used inside the admin panel");
  return ctx;
}

export function errorText(err: unknown): string {
  return err instanceof Error ? err.message : "Something went wrong.";
}

/** Turns a Zambian number like 0963980042 into 260963980042 for WhatsApp links. */
export function toWhatsAppNumber(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.startsWith("260")) return digits;
  if (digits.startsWith("0") && digits.length === 10) return `260${digits.slice(1)}`;
  if (digits.length === 9) return `260${digits}`;
  return digits;
}
