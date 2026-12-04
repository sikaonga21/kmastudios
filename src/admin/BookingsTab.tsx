import { useMemo, useState } from "react";
import { Mail, Phone, Search, Trash } from "lucide-react";
import type { Booking, BookingStatus, PaymentStatus } from "../../shared/types";
import { useToast } from "../context/Toast";
import { WhatsAppIcon } from "../components/WhatsAppIcon";
import { api, ApiError } from "../lib/api";
import { formatLong, fromISO, todayISO } from "../lib/dates";
import { errorText, toWhatsAppNumber, useAdmin } from "./context";

type Filter = "pending" | "confirmed" | "past" | "closed" | "all";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "pending", label: "New requests" },
  { key: "confirmed", label: "Confirmed" },
  { key: "past", label: "Past" },
  { key: "closed", label: "Declined & cancelled" },
  { key: "all", label: "All" },
];

const STATUS_LABEL: Record<BookingStatus, string> = {
  pending: "New request",
  confirmed: "Confirmed",
  declined: "Declined",
  cancelled: "Cancelled",
};

const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  unpaid: "Not paid",
  deposit: "Deposit paid",
  paid: "Paid in full",
};

export function BookingsTab() {
  const { bookings, setBookings, site } = useAdmin();
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>("pending");
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const today = todayISO();

  const tests: Record<Filter, (b: Booking) => boolean> = useMemo(
    () => ({
      pending: (b) => b.status === "pending" && b.date >= today,
      confirmed: (b) => b.status === "confirmed" && b.date >= today,
      past: (b) => b.date < today && (b.status === "confirmed" || b.status === "pending"),
      closed: (b) => b.status === "declined" || b.status === "cancelled",
      all: () => true,
    }),
    [today],
  );

  const categoryName = (id: string) => site.categories.find((c) => c.id === id)?.name ?? "Deleted category";

  const q = query.trim().toLowerCase();
  const list = bookings
    .filter(tests[filter])
    .filter(
      (b) =>
        !q ||
        `${b.name} ${b.phone} ${b.email} ${b.ref} ${b.location} ${categoryName(b.categoryId)}`.toLowerCase().includes(q),
    )
    .sort((a, b) => (filter === "past" ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date)));

  const upcomingConfirmed = bookings.filter(tests.confirmed);
  const stats = [
    { label: "New requests", value: bookings.filter(tests.pending).length },
    { label: "Upcoming shoots", value: upcomingConfirmed.length },
    { label: "Waiting for deposit", value: upcomingConfirmed.filter((b) => b.payment === "unpaid").length },
  ];

  async function update(booking: Booking, patch: { status?: BookingStatus; payment?: PaymentStatus; force?: boolean }) {
    setBusyId(booking.id);
    try {
      const updated = await api.admin.updateBooking(booking.id, patch);
      setBookings((all) => all && all.map((b) => (b.id === updated.id ? updated : b)));
      if (patch.status) toast(`Booking ${STATUS_LABEL[patch.status].toLowerCase()}`);
      else toast("Payment updated");
    } catch (err) {
      if (err instanceof ApiError && err.data.needsForce) {
        if (window.confirm(err.message)) await update(booking, { ...patch, force: true });
      } else {
        toast(errorText(err), "error");
      }
    } finally {
      setBusyId(null);
    }
  }

  async function remove(booking: Booking) {
    if (!window.confirm(`Delete the booking from ${booking.name} (${booking.ref})? This can't be undone.`)) return;
    try {
      await api.admin.deleteBooking(booking.id);
      setBookings((all) => all && all.filter((b) => b.id !== booking.id));
      toast("Booking deleted");
    } catch (err) {
      toast(errorText(err), "error");
    }
  }

  function clientMessage(b: Booking): string {
    const first = b.name.split(/\s+/)[0];
    const what = `${categoryName(b.categoryId)} shoot on ${formatLong(b.date)}`;
    if (b.status === "confirmed") {
      return `Hi ${first}, this is ${site.settings.name}. Your ${what} is confirmed (ref ${b.ref}). See you then!`;
    }
    return `Hi ${first}, this is ${site.settings.name} about your booking request ${b.ref} for a ${what}.`;
  }

  return (
    <div className="admin-page">
      <header className="admin-head">
        <div>
          <h1>Bookings</h1>
          <p>New requests arrive here from the booking form. Confirm them, then track the deposit.</p>
        </div>
      </header>

      <div className="stats">
        {stats.map((s) => (
          <div key={s.label} className="stat">
            <strong>{s.value}</strong>
            <span>{s.label}</span>
          </div>
        ))}
      </div>

      <div className="toolbar">
        <div className="pills" role="tablist">
          {FILTERS.map((f) => (
            <button
              key={f.key}
              type="button"
              role="tab"
              aria-selected={filter === f.key}
              className={`pill-btn${filter === f.key ? " active" : ""}`}
              onClick={() => setFilter(f.key)}
            >
              {f.label}
              <span className="pill-count">{bookings.filter(tests[f.key]).length}</span>
            </button>
          ))}
        </div>
        <label className="search search-sm">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search name, phone, ref…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search bookings"
          />
        </label>
      </div>

      {list.length === 0 ? (
        <div className="panel empty-small">
          {bookings.length === 0
            ? "No bookings yet. When someone fills in the booking form, it shows up here."
            : "Nothing in this list."}
        </div>
      ) : (
        <div className="booking-list">
          {list.map((b) => {
            const date = fromISO(b.date);
            const busy = busyId === b.id;
            return (
              <article key={b.id} className={`panel booking status-${b.status}`}>
                <div className="booking-date" aria-hidden="true">
                  <span>{date.toLocaleDateString("en-GB", { weekday: "short" })}</span>
                  <strong>{date.getDate()}</strong>
                  <span>{date.toLocaleDateString("en-GB", { month: "short", year: "numeric" })}</span>
                </div>

                <div className="booking-main">
                  <div className="booking-top">
                    <h3>{b.name}</h3>
                    <span className={`status-pill status-pill-${b.status}`}>{STATUS_LABEL[b.status]}</span>
                    <span className="ref-chip">{b.ref}</span>
                  </div>
                  <p className="booking-meta">
                    <strong>{categoryName(b.categoryId)}</strong> · {formatLong(b.date)}
                    {b.time && ` · ${b.time}`}
                  </p>
                  <p className="booking-meta">
                    {b.location}
                    {b.people && ` · ${b.people} people`}
                  </p>
                  {b.notes && <p className="booking-notes">{b.notes}</p>}
                  <div className="booking-contact">
                    <a href={`tel:${b.phone.replace(/[^\d+]/g, "")}`}>
                      <Phone size={16} /> {b.phone}
                    </a>
                    <a
                      href={`https://wa.me/${toWhatsAppNumber(b.phone)}?text=${encodeURIComponent(clientMessage(b))}`}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <WhatsAppIcon size={16} /> WhatsApp
                    </a>
                    {b.email && (
                      <a href={`mailto:${b.email}?subject=${encodeURIComponent(`Your booking ${b.ref}`)}`}>
                        <Mail size={16} /> {b.email}
                      </a>
                    )}
                  </div>
                  <p className="fine">
                    Requested {new Date(b.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                  </p>
                </div>

                <div className="booking-actions">
                  {b.status === "pending" && (
                    <>
                      <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => update(b, { status: "confirmed" })}>
                        Confirm
                      </button>
                      <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => update(b, { status: "declined" })}>
                        Decline
                      </button>
                    </>
                  )}
                  {b.status === "confirmed" && (
                    <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => update(b, { status: "cancelled" })}>
                      Cancel booking
                    </button>
                  )}
                  {(b.status === "declined" || b.status === "cancelled") && (
                    <button className="btn btn-outline btn-sm" disabled={busy} onClick={() => update(b, { status: "pending" })}>
                      Move back to requests
                    </button>
                  )}
                  <label className="field field-sm">
                    <span>Payment</span>
                    <select
                      value={b.payment}
                      disabled={busy}
                      onChange={(e) => update(b, { payment: e.target.value as PaymentStatus })}
                      className={`pay-${b.payment}`}
                    >
                      {(Object.keys(PAYMENT_LABEL) as PaymentStatus[]).map((p) => (
                        <option key={p} value={p}>
                          {PAYMENT_LABEL[p]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button className="icon-btn danger" onClick={() => remove(b)} aria-label={`Delete booking ${b.ref}`} title="Delete">
                    <Trash size={18} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
