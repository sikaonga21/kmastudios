import { useLayoutEffect, useRef, useState } from "react";
import type { Photo } from "../../shared/types";
import { PhotoCard } from "./PhotoCard";

const GAP = 16;

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/**
 * Pinterest-style grid: photos keep their shape and each one goes into the
 * shortest column, so the feed reads left to right.
 */
export function Masonry({ photos, minColumn = 236 }: { photos: Photo[]; minColumn?: number }) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const min = width < 560 ? 150 : minColumn;
  const count = width ? Math.max(2, Math.floor((width + GAP) / (min + GAP))) : 0;
  const columnWidth = count ? (width - GAP * (count - 1)) / count : 0;

  const columns: Photo[][] = Array.from({ length: count }, () => []);
  const heights = new Array<number>(count).fill(0);
  for (const photo of photos) {
    let shortest = 0;
    for (let i = 1; i < count; i++) if (heights[i] < heights[shortest]) shortest = i;
    columns[shortest]?.push(photo);
    heights[shortest] += columnWidth * (photo.height / photo.width) + (photo.title ? 44 : 0) + GAP;
  }

  return (
    <div ref={ref} className="masonry" style={{ gap: GAP }}>
      {columns.map((column, i) => (
        <div className="masonry-col" key={i} style={{ gap: GAP }}>
          {column.map((photo) => (
            <PhotoCard key={photo.id} photo={photo} />
          ))}
        </div>
      ))}
    </div>
  );
}
