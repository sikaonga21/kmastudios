import { useCallback, useEffect, useState } from "react";
import { Ban, Undo2 } from "lucide-react";
import type { AdminAvailability } from "../../shared/types";
import { useToast } from "../context/Toast";
import { Calendar, type DayView } from "../components/Calendar";
import { api } from "../lib/api";
import { formatLong, monthBounds, monthStart, todayISO } from "../lib/dates";
import { errorText, useAdmin } from "./context";

export function CalendarTab() {
  const { site, bookings, reloadSite } = useAdmin();
  const toast = useToast();
  const [month, setMonth] = useState(() => monthStart(new Date()));
  const [data, setData] = useState<AdminAvailability | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [capacity, setCapacity] = useState(String(site.settings.dailyCapacity));
  const [busy, setBusy] = useState(false);
  const { from, to } = monthBounds(month);

  const load = useCallback(async () => {
    try {
      setData(await api.admin.availability(from, to));
    } catch (err) {
      toast(errorText(err), "error");
    }
  }, [from, to, toast]);

  // Reload when the month changes or a booking's status changes.
  useEffect(() => {
    void load();
  }, [load, bookings]);

  useEffect(() => {
    setCapacity(String(site.settings.dailyCapacity));
  }, [site.settings.dailyCapacity]);

  useEffect(() => {
    setNote("");
  }, [selected]);

  const today = data?.today ?? todayISO();

  function dayView(iso: string): DayView {
    const d = data?.days[iso];
    if (!d) return {};
    const tone = iso < today ? "past" : d.status;
    return {
      tone,
      srLabel: [
        d.status === "full" && "fully booked",
        d.confirmed && `${d.confirmed} confirmed`,
        d.pending && `${d.pending} new requests`,
      ]
        .filter(Boolean)
        .join(", "),
      detail: (
        <span className="day-badges">
          {d.status === "full" && <span className="badge badge-full">Full</span>}
          {d.confirmed > 0 && <span className="badge badge-ok">{d.confirmed} booked</span>}
          {d.pending > 0 && <span className="badge badge-new">{d.pending} new</span>}
        </span>
      ),
    };
  }

  async function saveCapacity() {
    const n = Number(capacity);
    if (!Number.isInteger(n) || n < 0 || n > 50) {
      toast("Enter a whole number from 0 to 50.", "error");
      return;
    }
    try {
      await api.admin.saveSettings({ dailyCapacity: n });
      await reloadSite();
      await load();
      toast("Daily limit saved");
    } catch (err) {
      toast(errorText(err), "error");
    }
  }

  async function block() {
    if (!selected) return;
    setBusy(true);
    try {
      await api.admin.block(selected, note.trim());
      await load();
      toast("Date marked as fully booked");
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  async function unblock() {
    if (!selected) return;
    setBusy(true);
    try {
      await api.admin.unblock(selected);
      await load();
      toast("Date is open again");
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusy(false);
    }
  }

  const day = selected ? data?.days[selected] : undefined;
  const dayBookings = selected ? bookings.filter((b) => b.date === selected) : [];
  const categoryName = (id: string) => site.categories.find((c) => c.id === id)?.name ?? "Deleted category";
  const cap = data?.capacity ?? site.settings.dailyCapacity;

  return (
    <div className="admin-page">
      <header className="admin-head">
        <div>
          <h1>Calendar & availability</h1>
          <p>Click a date to see its bookings or mark it as fully booked. Clients can't book a fully booked date.</p>
        </div>
      </header>

      <section className="panel capacity">
        <div>
          <h2>Shoots per day</h2>
          <p className="muted">
            When confirmed bookings on a date reach this number, the website shows that date as fully booked
            automatically. Set it to 0 to only use the manual switch.
          </p>
        </div>
        <div className="capacity-input">
          <input
            type="number"
            min={0}
            max={50}
            value={capacity}
            onChange={(e) => setCapacity(e.target.value)}
            aria-label="Shoots per day"
          />
          <button className="btn btn-primary" onClick={saveCapacity} disabled={capacity === String(site.settings.dailyCapacity)}>
            Save
          </button>
        </div>
      </section>

      <div className="calendar-layout">
        <section className="panel">
          <Calendar
            month={month}
            onMonthChange={setMonth}
            selected={selected}
            onSelect={setSelected}
            dayView={dayView}
            loading={!data}
            size="lg"
          />
          <div className="legend">
            <span>
              <i className="dot dot-full" /> Fully booked
            </span>
            <span>
              <i className="dot dot-limited" /> One slot left
            </span>
            <span>
              <i className="badge badge-new">new</i> Waiting for you to confirm
            </span>
          </div>
        </section>

        <aside className="panel day-panel">
          {!selected || !day ? (
            <p className="muted">Pick a date on the calendar.</p>
          ) : (
            <>
              <h2>{formatLong(selected)}</h2>
              <p className={`day-status day-status-${day.status}`}>
                {day.status === "full" ? "Fully booked" : day.status === "limited" ? "One slot left" : "Open for bookings"}
              </p>

              {day.blocked ? (
                <div className="day-block">
                  <p>
                    You marked this date as fully booked
                    {day.blocked.note ? `: “${day.blocked.note}”` : "."}
                  </p>
                  <button className="btn btn-outline" onClick={unblock} disabled={busy}>
                    <Undo2 size={18} /> Open this date again
                  </button>
                </div>
              ) : (
                <div className="day-block">
                  {day.status === "full" && (
                    <p className="fine">
                      Full automatically: {day.confirmed} confirmed shoot{day.confirmed === 1 ? "" : "s"} and your limit is {cap}.
                    </p>
                  )}
                  <label className="field">
                    <span>Note for the team (not shown to clients)</span>
                    <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Team travelling to Ndola" />
                  </label>
                  <button className="btn btn-danger" onClick={block} disabled={busy}>
                    <Ban size={18} /> Mark as fully booked
                  </button>
                </div>
              )}

              <h3>Bookings on this day</h3>
              {dayBookings.length === 0 ? (
                <p className="muted">No bookings yet.</p>
              ) : (
                <ul className="day-bookings">
                  {dayBookings.map((b) => (
                    <li key={b.id}>
                      <span className={`status-pill status-pill-${b.status}`}>{b.status}</span>
                      <div>
                        <strong>{b.name}</strong>
                        <span>
                          {categoryName(b.categoryId)} · {b.time || "Time not set"} · {b.ref}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
