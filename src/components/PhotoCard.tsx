import { useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { Share2 } from "lucide-react";
import type { Photo } from "../../shared/types";
import { useSite } from "../context/SiteData";
import { useToast } from "../context/Toast";
import { shareOrCopy } from "../lib/links";

export function photoUrl(photo: Photo): string {
  return `${window.location.origin}/?photo=${photo.id}`;
}

export function PhotoCard({ photo }: { photo: Photo }) {
  const { categoryById } = useSite();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const toast = useToast();
  const [loaded, setLoaded] = useState(false);
  const category = categoryById.get(photo.categoryId);
  const label = photo.title || category?.name || "Photo";

  function open() {
    const next = new URLSearchParams(params);
    next.set("photo", photo.id);
    // Switching photos inside the viewer replaces the entry, so "close" still goes back to the page.
    const inViewer = params.has("photo");
    setParams(next, {
      replace: inViewer,
      state: inViewer ? location.state : { modal: true },
      preventScrollReset: true,
    });
  }

  async function share() {
    const result = await shareOrCopy(label, photoUrl(photo));
    if (result === "copied") toast("Link copied");
  }

  return (
    <figure className="pin">
      <div
        className={`pin-media${loaded ? " is-loaded" : ""}`}
        style={{ aspectRatio: `${photo.width} / ${photo.height}`, background: category?.tones[0] }}
      >
        <img src={photo.src} alt={label} loading="lazy" decoding="async" onLoad={() => setLoaded(true)} />
        <button type="button" className="pin-open" onClick={open} aria-label={`Open ${label}`} />
        <div className="pin-overlay">
          {category && (
            <Link to={`/book?type=${category.slug}`} className="btn btn-gold pin-book">
              Book
            </Link>
          )}
          <div className="pin-overlay-bottom">
            {category && (
              <Link to={`/c/${category.slug}`} className="pin-chip">
                {category.name}
              </Link>
            )}
            <button type="button" className="pin-round" onClick={share} aria-label="Share photo">
              <Share2 size={16} />
            </button>
          </div>
        </div>
      </div>
      {photo.title && <figcaption className="pin-title">{photo.title}</figcaption>}
    </figure>
  );
}
