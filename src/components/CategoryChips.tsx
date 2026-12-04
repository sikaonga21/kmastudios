import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useSite } from "../context/SiteData";

/** The scrolling row of category tabs under the search bar. */
export function CategoryChips() {
  const { categories } = useSite();
  const { pathname } = useLocation();
  const rowRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;
    const update = () =>
      setEdges({
        start: row.scrollLeft <= 4,
        end: row.scrollLeft + row.clientWidth >= row.scrollWidth - 4,
      });
    update();
    row.addEventListener("scroll", update, { passive: true });
    const observer = new ResizeObserver(update);
    observer.observe(row);
    return () => {
      row.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [categories.length]);

  // Keep the active chip in view sideways, without moving the page up or down.
  useEffect(() => {
    const row = rowRef.current;
    const chip = row?.querySelector<HTMLElement>(".chip.active");
    if (!row || !chip) return;
    const outside = chip.offsetLeft < row.scrollLeft || chip.offsetLeft + chip.offsetWidth > row.scrollLeft + row.clientWidth;
    if (outside) row.scrollTo({ left: Math.max(0, chip.offsetLeft - 48) });
  }, [pathname]);

  const scroll = (dir: number) => rowRef.current?.scrollBy({ left: dir * 320, behavior: "smooth" });

  return (
    <div className={`chips${edges.start ? "" : " fade-start"}${edges.end ? "" : " fade-end"}`}>
      {!edges.start && (
        <button type="button" className="chips-arrow left" onClick={() => scroll(-1)} aria-label="Scroll categories left">
          <ChevronLeft size={20} />
        </button>
      )}
      <div className="chips-row" ref={rowRef}>
        <NavLink to="/" end className={({ isActive }) => `chip${isActive ? " active" : ""}`}>
          All
        </NavLink>
        {categories.map((c) => (
          <NavLink key={c.id} to={`/c/${c.slug}`} className={({ isActive }) => `chip${isActive ? " active" : ""}`}>
            {c.name}
          </NavLink>
        ))}
      </div>
      {!edges.end && (
        <button type="button" className="chips-arrow right" onClick={() => scroll(1)} aria-label="Scroll categories right">
          <ChevronRight size={20} />
        </button>
      )}
    </div>
  );
}
