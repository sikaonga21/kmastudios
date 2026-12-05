import type {
  AdminAvailability,
  AdminEngagement,
  AdminSession,
  Booking,
  BookingInput,
  BookingStatus,
  Category,
  CommentInput,
  PaymentStatus,
  Photo,
  PhotoSocial,
  PublicAvailability,
  PublicComment,
  SiteData,
  StudioSettings,
} from "../../shared/types";
import { visitorId } from "./visitor";

const TOKEN_KEY = "kma-admin-token";

export class ApiError extends Error {
  status: number;
  data: Record<string, unknown>;
  constructor(status: number, message: string, data: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export const session = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

/** Called when an admin request comes back 401, so the panel can show the login screen. */
let onSignedOut: () => void = () => {};
export function setSignedOutHandler(handler: () => void) {
  onSignedOut = handler;
}

async function request<T>(method: string, url: string, payload?: unknown, attempt = 1): Promise<T> {
  const headers: Record<string, string> = {};
  const token = session.get();
  if (token && url.startsWith("/api/admin")) headers.Authorization = `Bearer ${token}`;
  // Likes and comments belong to this browser.
  if (url.startsWith("/api/photos/")) headers["X-Visitor"] = visitorId();
  let body: BodyInit | undefined;
  if (payload instanceof FormData) body = payload;
  else if (payload !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(payload);
  }

  let res: Response;
  try {
    res = await fetch(url, { method, headers, body });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check your internet connection and try again.", {});
  }

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    // Two changes landed at the same moment and ours was not saved: send it again.
    if (res.status === 409 && data.retry && attempt < 5) {
      await new Promise((resolve) => setTimeout(resolve, 150 * attempt + Math.random() * 200));
      return request<T>(method, url, payload, attempt + 1);
    }
    if (res.status === 401 && url.startsWith("/api/admin") && url !== "/api/admin/login") {
      session.clear();
      onSignedOut();
    }
    throw new ApiError(res.status, errorMessage(res.status, data), data);
  }
  return data as T;
}

function errorMessage(status: number, data: Record<string, unknown>): string {
  if (typeof data.error === "string") return data.error;
  if (status === 413) return "That image is too large to upload. Try a smaller one.";
  if (status === 404) return "The website's server isn't answering. Please try again later.";
  if (status >= 500) return "The website's server had a problem. Please try again in a moment.";
  return `Request failed (${status}).`;
}

export const api = {
  site: () => request<SiteData>("GET", "/api/site"),
  availability: (from: string, to: string) =>
    request<PublicAvailability>("GET", `/api/availability?from=${from}&to=${to}`),
  book: (input: BookingInput) => request<{ ref: string }>("POST", "/api/bookings", input),

  photoSocial: (photoId: string) => request<PhotoSocial>("GET", `/api/photos/${encodeURIComponent(photoId)}/social`),
  like: (photoId: string, liked: boolean) =>
    request<{ likes: number; liked: boolean }>("PUT", `/api/photos/${encodeURIComponent(photoId)}/like`, { liked }),
  comment: (photoId: string, input: CommentInput) =>
    request<PublicComment>("POST", `/api/photos/${encodeURIComponent(photoId)}/comments`, input),
  deleteComment: (photoId: string, commentId: string) =>
    request<{ ok: true }>(
      "DELETE",
      `/api/photos/${encodeURIComponent(photoId)}/comments/${encodeURIComponent(commentId)}`,
    ),

  admin: {
    login: (password: string) => request<{ token: string }>("POST", "/api/admin/login", { password }),
    me: () => request<AdminSession>("GET", "/api/admin/me"),
    changePassword: (current: string, next: string) =>
      request<{ token: string }>("POST", "/api/admin/password", { current, next }),
    site: () => request<SiteData>("GET", "/api/admin/site"),
    saveSettings: (patch: Partial<StudioSettings>) =>
      request<StudioSettings>("PUT", "/api/admin/settings", patch),
    uploadLogo: (file: Blob, name: string) => {
      const form = new FormData();
      form.append("file", file, name);
      return request<StudioSettings>("POST", "/api/admin/logo", form);
    },
    removeLogo: () => request<StudioSettings>("DELETE", "/api/admin/logo"),

    createCategory: (name: string, description: string) =>
      request<Category>("POST", "/api/admin/categories", { name, description }),
    updateCategory: (
      id: string,
      patch: Partial<Pick<Category, "name" | "description" | "icon" | "visible" | "coverPhotoId">>,
    ) =>
      request<Category>("PATCH", `/api/admin/categories/${id}`, patch),
    deleteCategory: (id: string) => request<{ ok: true }>("DELETE", `/api/admin/categories/${id}`),
    reorderCategories: (ids: string[]) => request<Category[]>("PUT", "/api/admin/categories/order", { ids }),

    uploadPhoto: (categoryId: string, file: Blob, name: string, width: number, height: number) => {
      const form = new FormData();
      form.append("categoryId", categoryId);
      form.append("width", String(width));
      form.append("height", String(height));
      form.append("file", file, name);
      return request<Photo>("POST", "/api/admin/photos", form);
    },
    updatePhoto: (id: string, patch: Partial<Pick<Photo, "title" | "categoryId">>) =>
      request<Photo>("PATCH", `/api/admin/photos/${id}`, patch),
    deletePhoto: (id: string) => request<{ ok: true }>("DELETE", `/api/admin/photos/${id}`),
    removeSamples: () => request<{ removed: number }>("POST", "/api/admin/photos/remove-samples"),

    engagement: () => request<AdminEngagement>("GET", "/api/admin/engagement"),
    deleteComment: (id: string) => request<{ ok: true }>("DELETE", `/api/admin/comments/${encodeURIComponent(id)}`),

    bookings: () => request<Booking[]>("GET", "/api/admin/bookings"),
    updateBooking: (id: string, patch: { status?: BookingStatus; payment?: PaymentStatus; force?: boolean }) =>
      request<Booking>("PATCH", `/api/admin/bookings/${id}`, patch),
    deleteBooking: (id: string) => request<{ ok: true }>("DELETE", `/api/admin/bookings/${id}`),

    availability: (from: string, to: string) =>
      request<AdminAvailability>("GET", `/api/admin/availability?from=${from}&to=${to}`),
    block: (date: string, note: string) => request<{ date: string }>("PUT", `/api/admin/blocked/${date}`, { note }),
    unblock: (date: string) => request<{ ok: true }>("DELETE", `/api/admin/blocked/${date}`),
  },
};
