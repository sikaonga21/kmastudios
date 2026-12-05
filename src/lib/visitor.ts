const VISITOR_KEY = "kma-visitor";
const NAME_KEY = "kma-comment-name";
const VALID_ID = /^[A-Za-z0-9-]{16,64}$/;

let fallbackId: string | null = null;

function makeId(): string {
  // getRandomValues works on plain http too (e.g. testing on a phone over Wi-Fi), unlike randomUUID.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * A random id for this browser, kept in localStorage. Likes and comments are tied
 * to it, so people can unlike a photo or delete their own comment later.
 */
export function visitorId(): string {
  try {
    let id = localStorage.getItem(VISITOR_KEY);
    if (!id || !VALID_ID.test(id)) {
      id = makeId();
      localStorage.setItem(VISITOR_KEY, id);
    }
    return id;
  } catch {
    // Storage blocked (some private modes): keep one id for this visit.
    return (fallbackId ??= makeId());
  }
}

/** The name someone last commented with, so they don't type it every time. */
export const commentName = {
  get(): string {
    try {
      return localStorage.getItem(NAME_KEY) ?? "";
    } catch {
      return "";
    }
  },
  set(name: string) {
    try {
      localStorage.setItem(NAME_KEY, name);
    } catch {
      // Not important if it can't be remembered.
    }
  },
};
