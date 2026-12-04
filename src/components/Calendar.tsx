import type { ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { addMonths, formatLong, formatMonth, monthGrid, WEEKDAYS } from "../lib/dates";

export interface DayView {
  disabled?: boolean;
  tone?: "available" | "limited" | "full" | "past";
  /** Small text or badges under the day number. */
  detail?: ReactNode;
  /** Extra words for screen readers, e.g. "fully booked". */
  srLabel?: string;
}

interface CalendarProps {
  month: Date;
  onMonthChange: (month: Date) => void;
  /** Earliest month the person can go back to. */
  minMonth?: Date;
  selected?: string | null;
  onSelect?: (iso: string) => void;
  dayView: (iso: string) => DayView;
  loading?: boolean;
  size?: "md" | "lg";
}

export function Calendar({ month, onMonthChange, minMonth, selected, onSelect, dayView, loading, size = "md" }: CalendarProps) {
  const canGoBack = !minMonth || month > minMonth;
  return (
    <div className={`calendar calendar-${size}${loading ? " is-loading" : ""}`}>
      <div className="calendar-head">
        <button
          type="button"
          className="icon-btn"
          onClick={() => onMonthChange(addMonths(month, -1))}
          disabled={!canGoBack}
          aria-label="Previous month"
        >
          <ChevronLeft size={20} />
        </button>
        <h3 aria-live="polite">{formatMonth(month)}</h3>
        <button type="button" className="icon-btn" onClick={() => onMonthChange(addMonths(month, 1))} aria-label="Next month">
          <ChevronRight size={20} />
        </button>
      </div>
      <div className="calendar-grid" role="grid">
        {WEEKDAYS.map((d) => (
          <div key={d} className="calendar-weekday" role="columnheader">
            {d}
          </div>
        ))}
        {monthGrid(month).map(({ iso, inMonth, day }) => {
          if (!inMonth) return <div key={iso} className="calendar-day outside" aria-hidden="true" />;
          const view = dayView(iso);
          const isSelected = selected === iso;
          return (
            <button
              key={iso}
              type="button"
              role="gridcell"
              className={`calendar-day tone-${view.tone ?? "available"}${isSelected ? " selected" : ""}`}
              disabled={view.disabled}
              aria-pressed={isSelected}
              aria-label={`${formatLong(iso)}${view.srLabel ? `, ${view.srLabel}` : ""}`}
              onClick={() => onSelect?.(iso)}
            >
              <span className="calendar-num">{day}</span>
              {view.detail}
            </button>
          );
        })}
      </div>
    </div>
  );
}
