/** An error with an HTTP status and a message that is safe to show to people. */
export class HttpError extends Error {
  status: number;
  extra: Record<string, unknown>;
  constructor(status: number, message: string, extra: Record<string, unknown> = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export const STORAGE_NOT_CONNECTED =
  "The website's database isn't connected yet, so changes and bookings can't be saved. " +
  "In Vercel, open this project's Storage tab, connect Upstash for Redis and a Blob store, then redeploy.";
