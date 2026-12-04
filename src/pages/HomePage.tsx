import { useEffect, useMemo } from "react";
import { Link, useParams, useSearchParams } from "react-router";
import { CalendarPlus, Mail, MapPin, Phone, Plane, Share2 } from "lucide-react";
import type { Photo } from "../../shared/types";
import { useSite } from "../context/SiteData";
import { useToast } from "../context/Toast";
import { CategoryChips } from "../components/CategoryChips";
import { Masonry } from "../components/Masonry";
import { ShuffleDeck } from "../components/ShuffleDeck";
import { WhatsAppIcon } from "../components/WhatsAppIcon";
import { mailLink, shareOrCopy, telLink, whatsappLink } from "../lib/links";
import { NotFound } from "./NotFound";

/** Interleaves categories so the "All" feed feels varied, newest first within each. */
function mixFeed(photos: Photo[]): Photo[] {
  const groups = new Map<string, Photo[]>();
  for (const photo of photos) {
    const group = groups.get(photo.categoryId);
    if (group) group.push(photo);
    else groups.set(photo.categoryId, [photo]);
  }
  const lists = [...groups.values()];
  const out: Photo[] = [];
  for (let i = 0; out.length < photos.length; i++) {
    for (const list of lists) if (list[i]) out.push(list[i]);
  }
  return out;
}

function Welcome() {
  const { settings, photos } = useSite();
  // Real photos once there are a few; a mix of categories so the shuffle feels varied.
  const deck = useMemo(() => {
    const real = photos.filter((p) => !p.sample);
    return mixFeed(real.length >= 3 ? real : photos).slice(0, 12);
  }, [photos]);

  return (
    <section className="welcome">
      <div className="welcome-text">
        <p className="eyebrow">
          <MapPin size={16} /> {settings.location}
          <span className="sep" />
          <Plane size={16} /> {settings.travelNote}
        </p>
        <h1>{settings.tagline}</h1>
        <p className="welcome-services">{settings.services.join("  •  ")}</p>
        <div className="welcome-actions">
          <Link to="/book" className="btn btn-primary btn-lg">
            <CalendarPlus size={18} /> Book to secure your date
          </Link>
          <a
            className="btn btn-outline btn-lg"
            href={whatsappLink(settings, `Hi ${settings.name}, I'd like to book a shoot.`)}
            target="_blank"
            rel="noreferrer"
          >
            <WhatsAppIcon /> DM us
          </a>
        </div>
        <p className="welcome-contact">
          <a href={telLink(settings.phone)}>
            <Phone size={16} /> {settings.phone}
          </a>
          <a href={mailLink(settings.email, "Booking enquiry")}>
            <Mail size={16} /> {settings.email}
          </a>
        </p>
      </div>
      <ShuffleDeck photos={deck} />
    </section>
  );
}

export function HomePage() {
  const { photos, categories, settings, categoryById } = useSite();
  const { slug } = useParams();
  const [params] = useSearchParams();
  const toast = useToast();
  const query = (params.get("q") ?? "").trim();
  const q = query.toLowerCase();
  const category = slug ? categories.find((c) => c.slug === slug) : undefined;

  const feed = useMemo(() => {
    let list = category ? photos.filter((p) => p.categoryId === category.id) : mixFeed(photos);
    if (q) {
      list = list.filter((p) => {
        const c = categoryById.get(p.categoryId);
        return `${p.title} ${c?.name ?? ""} ${c?.description ?? ""}`.toLowerCase().includes(q);
      });
    }
    return list;
  }, [photos, category, q, categoryById]);

  useEffect(() => {
    document.title = category
      ? `${category.name} · ${settings.name}`
      : `${settings.name} · Photography & Film · ${settings.location}`;
  }, [category, settings.name, settings.location]);

  if (slug && !category) return <NotFound />;

  async function shareBoard() {
    if (!category) return;
    const result = await shareOrCopy(`${category.name} · ${settings.name}`, window.location.href);
    if (result === "copied") toast("Link copied");
  }

  return (
    <>
      <CategoryChips />

      {!category && !q && <Welcome />}

      {category && (
        <header className="board-head">
          <h1>{category.name}</h1>
          {category.description && <p>{category.description}</p>}
          <span className="muted">
            {feed.length} {feed.length === 1 ? "photo" : "photos"}
          </span>
          <div className="board-actions">
            <Link to={`/book?type=${category.slug}`} className="btn btn-gold btn-lg">
              <CalendarPlus size={18} /> Book this shoot
            </Link>
            <button type="button" className="icon-btn icon-btn-filled" onClick={shareBoard} aria-label="Share this category">
              <Share2 size={20} />
            </button>
          </div>
        </header>
      )}

      {q && (
        <p className="results-line">
          {feed.length} {feed.length === 1 ? "result" : "results"} for “{query}”
          {category ? ` in ${category.name}` : ""}
        </p>
      )}

      {feed.length > 0 ? (
        <Masonry photos={feed} />
      ) : (
        <div className="empty">
          <h2>{q ? "Nothing matches that search" : "Photos are coming soon"}</h2>
          <p>{q ? "Try another word, or browse the categories above." : "Check back shortly, or book your date now."}</p>
          <Link to="/book" className="btn btn-primary">
            Book a shoot
          </Link>
        </div>
      )}
    </>
  );
}
