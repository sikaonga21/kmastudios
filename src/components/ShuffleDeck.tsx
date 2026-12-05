import { useEffect, useRef, useState } from "react";
import type { Photo } from "../../shared/types";

const SHUFFLE_EVERY_MS = 3200;
const FLIP_MS = 900;

interface Card {
  id: number;
  /** 0 = back left, 1 = back right, 2 = front. */
  slot: number;
  photo: number;
  flipping: boolean;
}

function useReducedMotion(): boolean {
  const query = "(prefers-reduced-motion: reduce)";
  const [reduce, setReduce] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const update = () => setReduce(mq.matches);
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return reduce;
}

function preload(src: string | undefined) {
  if (src) new Image().src = src;
}

/**
 * Three stacked photos that keep shuffling: the front card flips over
 * (showing a new photo halfway through) and goes to the back of the pile.
 */
export function ShuffleDeck({ photos }: { photos: Photo[] }) {
  const reduceMotion = useReducedMotion();
  const [cards, setCards] = useState<Card[]>(() =>
    [0, 1, 2].map((i) => ({ id: i, slot: i, photo: i, flipping: false })),
  );
  const nextPhoto = useRef(3);
  const paused = useRef(false);
  const count = photos.length;

  useEffect(() => {
    if (count < 2 || reduceMotion) return;
    preload(photos[nextPhoto.current % count]?.src);
    const timers: number[] = [];

    const interval = window.setInterval(() => {
      if (paused.current || document.hidden) return;

      // Everyone moves one place along; the front card heads to the back, flipping.
      setCards((cs) => cs.map((c) => ({ ...c, slot: (c.slot + 1) % 3, flipping: c.slot === 2 })));

      // Halfway through the flip the card is edge-on, so its photo can change unseen.
      const photo = nextPhoto.current++ % count;
      timers.push(
        window.setTimeout(() => {
          setCards((cs) => cs.map((c) => (c.flipping ? { ...c, photo } : c)));
          preload(photos[nextPhoto.current % count]?.src);
        }, FLIP_MS / 2),
        window.setTimeout(() => setCards((cs) => cs.map((c) => ({ ...c, flipping: false }))), FLIP_MS),
      );
    }, SHUFFLE_EVERY_MS);

    return () => {
      window.clearInterval(interval);
      timers.forEach(window.clearTimeout);
    };
  }, [photos, count, reduceMotion]);

  if (count === 0) return null;

  return (
    <div
      className="welcome-collage"
      aria-hidden="true"
      // Only a real mouse pauses it: on phones a tap counts as "entering" and nothing ever "leaves".
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") paused.current = true;
      }}
      onPointerLeave={() => (paused.current = false)}
    >
      {cards.map((card) => {
        const photo = photos[card.photo % count];
        return (
          <div key={card.id} className={`deck-card slot-${card.slot}${card.flipping ? " flipping" : ""}`}>
            <div className="deck-card-inner">
              <img src={photo.src} alt="" />
            </div>
          </div>
        );
      })}
    </div>
  );
}
