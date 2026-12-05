import { useEffect, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { CalendarCheck, CircleCheck, Info, LoaderCircle, Phone } from "lucide-react";
import type { BookingInput, PublicAvailability } from "../../shared/types";
import { useSite } from "../context/SiteData";
import { Calendar, type DayView } from "../components/Calendar";
import { CategoryIconGlyph } from "../components/CategorySwatch";
import { CopyButton, PaymentDetails } from "../components/PaymentDetails";
import { WhatsAppIcon } from "../components/WhatsAppIcon";
import { api, ApiError } from "../lib/api";
import { formatLong, monthBounds, monthStart, todayISO } from "../lib/dates";
import { telLink, whatsappLink } from "../lib/links";

const TIMES = ["Morning (8:00–12:00)", "Afternoon (12:00–16:00)", "Golden hour / evening", "Full day", "Not sure yet"];

type FormState = Required<BookingInput>;

const EMPTY: FormState = {
  name: "",
  phone: "",
  email: "",
  categoryId: "",
  date: "",
  time: "",
  location: "",
  people: "",
  notes: "",
  website: "",
};

/** Loads which dates are booked for the month on screen, caching each month. */
function useAvailability(month: Date) {
  const [cache, setCache] = useState<Record<string, PublicAvailability>>({});
  const [error, setError] = useState<string | null>(null);
  const { from, to } = monthBounds(month);

  useEffect(() => {
    if (cache[from]) return;
    let live = true;
    api
      .availability(from, to)
      .then((a) => {
        if (!live) return;
        setCache((c) => ({ ...c, [from]: a }));
        setError(null);
      })
      .catch((err: Error) => live && setError(err.message));
    return () => {
      live = false;
    };
  }, [from, to, cache]);

  const refresh = () =>
    setCache((c) => {
      const next = { ...c };
      delete next[from];
      return next;
    });

  return { availability: cache[from], error, refresh };
}

export function BookPage() {
  const { categories, settings, categoryById } = useSite();
  const [params] = useSearchParams();
  const presetSlug = params.get("type");
  const [form, setForm] = useState<FormState>(() => ({
    ...EMPTY,
    categoryId: categories.find((c) => c.slug === presetSlug)?.id ?? "",
  }));
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const { availability, error: calendarError, refresh } = useAvailability(month);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ reference: string; form: FormState } | null>(null);
  const today = availability?.today ?? todayISO();

  useEffect(() => {
    const preset = categories.find((c) => c.slug === presetSlug);
    if (preset) setForm((f) => ({ ...f, categoryId: preset.id }));
  }, [presetSlug, categories]);

  useEffect(() => {
    document.title = `Book your date · ${settings.name}`;
  }, [settings.name]);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function dayView(iso: string): DayView {
    if (iso < today) return { disabled: true, tone: "past" };
    const status = availability?.days[iso];
    if (status === "full")
      return { disabled: true, tone: "full", detail: <span className="day-tag">Booked</span>, srLabel: "fully booked" };
    if (status === "limited")
      return { tone: "limited", detail: <span className="day-tag">1 left</span>, srLabel: "one slot left" };
    return { tone: "available", srLabel: "available" };
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.categoryId) {
      setError("Choose the type of shoot first.");
      return;
    }
    if (!form.date) {
      setError("Pick a date on the calendar.");
      return;
    }
    setSubmitting(true);
    try {
      const { ref } = await api.book(form);
      setDone({ reference: ref, form });
      window.scrollTo({ top: 0 });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
      if (err instanceof ApiError && err.data.full) {
        set("date", "");
        refresh();
      }
    } finally {
      setSubmitting(false);
    }
  }

  if (done) return <BookingDone reference={done.reference} form={done.form} />;

  const category = categoryById.get(form.categoryId);

  return (
    <div className="book">
      <header className="page-head">
        <h1>Book your date</h1>
        <p>
          Choose your shoot, pick an open date and tell us a little about it. We'll confirm with you on WhatsApp or by
          phone.
        </p>
      </header>

      <form className="book-grid" onSubmit={submit}>
        <div className="book-steps">
          <section className="panel">
            <h2 className="step-title">
              <span className="step-num">1</span> What are we shooting?
            </h2>
            <div className="type-grid" role="radiogroup" aria-label="Type of shoot">
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={form.categoryId === c.id}
                  className={`type-option${form.categoryId === c.id ? " selected" : ""}`}
                  onClick={() => set("categoryId", c.id)}
                >
                  <span className="type-icon">
                    <CategoryIconGlyph icon={c.icon} size={20} />
                  </span>
                  {c.name}
                </button>
              ))}
            </div>
          </section>

          <section className="panel">
            <h2 className="step-title">
              <span className="step-num">2</span> Pick a date
            </h2>
            <Calendar
              month={month}
              onMonthChange={setMonth}
              minMonth={monthStart(new Date())}
              selected={form.date}
              onSelect={(iso) => set("date", iso)}
              dayView={dayView}
              loading={!availability && !calendarError}
              size="lg"
            />
            <div className="legend">
              <span>
                <i className="dot dot-available" /> Open
              </span>
              <span>
                <i className="dot dot-limited" /> Last slot
              </span>
              <span>
                <i className="dot dot-full" /> Fully booked
              </span>
            </div>
            {calendarError && <p className="form-error">{calendarError}</p>}
          </section>

          <section className="panel">
            <h2 className="step-title">
              <span className="step-num">3</span> Your details
            </h2>
            <div className="field-grid">
              <label className="field">
                <span>Full name *</span>
                <input required autoComplete="name" value={form.name} onChange={(e) => set("name", e.target.value)} />
              </label>
              <label className="field">
                <span>Phone / WhatsApp *</span>
                <input
                  required
                  type="tel"
                  autoComplete="tel"
                  placeholder="09…"
                  value={form.phone}
                  onChange={(e) => set("phone", e.target.value)}
                />
              </label>
              <label className="field">
                <span>Email</span>
                <input type="email" autoComplete="email" value={form.email} onChange={(e) => set("email", e.target.value)} />
              </label>
              <label className="field">
                <span>Preferred time</span>
                <select value={form.time} onChange={(e) => set("time", e.target.value)}>
                  <option value="">Choose…</option>
                  {TIMES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Location / venue *</span>
                <input
                  required
                  placeholder="Town and venue"
                  value={form.location}
                  onChange={(e) => set("location", e.target.value)}
                />
              </label>
              <label className="field">
                <span>Number of people</span>
                <input inputMode="numeric" value={form.people} onChange={(e) => set("people", e.target.value)} />
              </label>
              <label className="field field-wide">
                <span>Tell us about your shoot</span>
                <textarea
                  rows={4}
                  placeholder="Theme, outfits, ideas, anything we should know"
                  value={form.notes}
                  onChange={(e) => set("notes", e.target.value)}
                />
              </label>
              <div className="hp" aria-hidden="true">
                <label>
                  Website
                  <input tabIndex={-1} autoComplete="off" value={form.website} onChange={(e) => set("website", e.target.value)} />
                </label>
              </div>
            </div>
          </section>
        </div>

        <aside className="panel book-summary">
          <h2>Your booking</h2>
          <dl className="summary-list">
            <div>
              <dt>Shoot</dt>
              <dd>{category?.name ?? "Not chosen yet"}</dd>
            </div>
            <div>
              <dt>Date</dt>
              <dd>{form.date ? formatLong(form.date) : "Not chosen yet"}</dd>
            </div>
            <div>
              <dt>Time</dt>
              <dd>{form.time || "Flexible"}</dd>
            </div>
          </dl>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={submitting}>
            {submitting ? <LoaderCircle size={18} className="spin" /> : <CalendarCheck size={18} />}
            {submitting ? "Sending…" : "Send booking request"}
          </button>
          <p className="fine">
            No payment is taken on this page. You'll get a booking reference and our payment details next. Your date is
            secured once your deposit is received.
          </p>
          <p className="fine">
            Prefer to talk? <a href={telLink(settings.phone)}>{settings.phone}</a> ·{" "}
            <a href={whatsappLink(settings, `Hi ${settings.name}, I'd like to book a shoot.`)} target="_blank" rel="noreferrer">
              WhatsApp
            </a>
          </p>
        </aside>
      </form>
    </div>
  );
}

function BookingDone({ reference, form }: { reference: string; form: FormState }) {
  const { settings, categoryById } = useSite();
  const category = categoryById.get(form.categoryId);
  const firstName = form.name.trim().split(/\s+/)[0];
  const proofMessage = `Hi ${settings.name}, here is my proof of payment for booking ${reference} (${category?.name ?? "shoot"} on ${formatLong(form.date)}).`;

  return (
    <div className="done">
      <section className="panel done-card">
        <CircleCheck size={56} className="done-icon" />
        <h1>Thank you, {firstName}! Your request is in.</h1>
        <p>We'll contact you on {form.phone} to confirm. Keep this booking reference:</p>
        <div className="ref-box">
          <strong>{reference}</strong>
          <CopyButton text={reference} />
        </div>
        <dl className="summary-list">
          <div>
            <dt>Shoot</dt>
            <dd>{category?.name}</dd>
          </div>
          <div>
            <dt>Date</dt>
            <dd>{formatLong(form.date)}</dd>
          </div>
          <div>
            <dt>Time</dt>
            <dd>{form.time || "Flexible"}</dd>
          </div>
          <div>
            <dt>Location</dt>
            <dd>{form.location}</dd>
          </div>
        </dl>
      </section>

      <section className="panel">
        <h2>Secure your date</h2>
        <p className="notice">
          <Info size={18} />
          <span>{settings.depositNote}</span>
        </p>
        <p>
          Use <strong>{reference}</strong> as your payment reference.
        </p>
        <PaymentDetails methods={settings.paymentMethods} />
        <div className="done-actions">
          <a className="btn btn-whatsapp btn-lg" href={whatsappLink(settings, proofMessage)} target="_blank" rel="noreferrer">
            <WhatsAppIcon /> Send proof of payment
          </a>
          <a className="btn btn-outline btn-lg" href={telLink(settings.phone)}>
            <Phone size={18} /> Call {settings.phone}
          </a>
          <Link to="/" className="btn btn-ghost btn-lg">
            Back to the gallery
          </Link>
        </div>
      </section>
    </div>
  );
}
