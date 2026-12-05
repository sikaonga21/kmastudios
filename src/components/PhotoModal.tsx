import { useCallback, useEffect, useMemo } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router";
import { ChevronLeft, ChevronRight, Link as LinkIcon, Phone, Share2, X } from "lucide-react";
import type { Photo } from "../../shared/types";
import { useSite } from "../context/SiteData";
import { useToast } from "../context/Toast";
import { copyText, shareOrCopy, telLink, whatsappLink } from "../lib/links";
import { Masonry } from "./Masonry";
import { Monogram } from "./Logo";
import { photoUrl } from "./PhotoCard";
import { Comments, SocialButtons, usePhotoSocial } from "./PhotoSocial";
import { WhatsAppIcon } from "./WhatsAppIcon";

/** Full-size view of one photo, opened with ?photo=<id> so it can be shared. */
export function PhotoModal() {
  const { photos } = useSite();
  const [params] = useSearchParams();
  const id = params.get("photo");
  const photo = id ? photos.find((p) => p.id === id) : undefined;
  return photo ? <PhotoViewer photo={photo} /> : null;
}

function PhotoViewer({ photo }: { photo: Photo }) {
  const { photos, settings, categoryById } = useSite();
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();
  const social = usePhotoSocial(photo.id);
  const category = categoryById.get(photo.categoryId);

  const siblings = useMemo(() => photos.filter((p) => p.categoryId === photo.categoryId), [photos, photo]);
  const index = siblings.findIndex((p) => p.id === photo.id);
  const related = useMemo(() => siblings.filter((p) => p.id !== photo.id), [siblings, photo]);

  const close = useCallback(() => {
    if ((location.state as { modal?: boolean } | null)?.modal) {
      navigate(-1);
    } else {
      const next = new URLSearchParams(params);
      next.delete("photo");
      setParams(next, { replace: true });
    }
  }, [location.state, navigate, params, setParams]);

  const go = useCallback(
    (step: number) => {
      if (index < 0 || siblings.length < 2) return;
      const target = siblings[(index + step + siblings.length) % siblings.length];
      const next = new URLSearchParams(params);
      next.set("photo", target.id);
      setParams(next, { replace: true, state: location.state });
    },
    [index, siblings, params, setParams, location.state],
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // While typing a comment, arrows move the cursor and Escape leaves the box.
      const typing = e.target instanceof HTMLElement && e.target.closest("input, textarea, select");
      if (typing) {
        if (e.key === "Escape") (e.target as HTMLElement).blur();
        return;
      }
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    document.addEventListener("keydown", onKey);
    document.body.classList.add("no-scroll");
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("no-scroll");
    };
  }, [close, go]);

  useEffect(() => {
    document.querySelector(".viewer")?.scrollTo(0, 0);
  }, [photo.id]);

  const title = photo.title || category?.name || "Photo";
  const url = photoUrl(photo);

  async function share() {
    const result = await shareOrCopy(title, url);
    if (result === "copied") toast("Link copied");
  }

  async function copy() {
    if (await copyText(url)) toast("Link copied");
  }

  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={title} onClick={close}>
      <button type="button" className="viewer-close icon-btn" onClick={close} aria-label="Close">
        <X size={24} />
      </button>

      <article className="viewer-card" onClick={(e) => e.stopPropagation()}>
        <div className="viewer-media" style={{ background: category?.tones[0] }}>
          <img src={photo.src} alt={title} />
          {siblings.length > 1 && (
            <>
              <button type="button" className="viewer-nav prev" onClick={() => go(-1)} aria-label="Previous photo">
                <ChevronLeft size={22} />
              </button>
              <button type="button" className="viewer-nav next" onClick={() => go(1)} aria-label="Next photo">
                <ChevronRight size={22} />
              </button>
            </>
          )}
        </div>

        <div className="viewer-side">
          <div className="viewer-actions">
            <div className="viewer-icons">
              <SocialButtons social={social} />
              <button type="button" className="icon-btn" onClick={share} aria-label="Share" title="Share">
                <Share2 size={20} />
              </button>
              <button type="button" className="icon-btn" onClick={copy} aria-label="Copy link" title="Copy link">
                <LinkIcon size={20} />
              </button>
            </div>
            {category && (
              <Link to={`/book?type=${category.slug}`} className="btn btn-gold">
                Book this shoot
              </Link>
            )}
          </div>

          {category && (
            <Link to={`/c/${category.slug}`} className="viewer-category">
              {category.name}
            </Link>
          )}
          <h2 className="viewer-title">{title}</h2>
          {category?.description && <p className="viewer-desc">{category.description}</p>}

          <div className="viewer-studio">
            <Monogram name={settings.name} />
            <div>
              <strong>{settings.name}</strong>
              <span>
                {settings.location} · {settings.travelNote}
              </span>
            </div>
          </div>

          <div className="viewer-contact">
            <a
              className="btn btn-outline"
              href={whatsappLink(
                settings,
                `Hi ${settings.name}, I love this ${category?.name ?? ""} photo and would like a shoot like it: ${url}`,
              )}
              target="_blank"
              rel="noreferrer"
            >
              <WhatsAppIcon /> DM us about this look
            </a>
            <a className="btn btn-ghost" href={telLink(settings.phone)}>
              <Phone size={18} /> {settings.phone}
            </a>
          </div>

          {photo.sample && (
            <p className="viewer-sample">This is a sample tile. The studio's real photos will appear here.</p>
          )}

          <Comments key={photo.id} photoId={photo.id} social={social} />
        </div>
      </article>

      {related.length > 0 && (
        <section className="viewer-more" onClick={(e) => e.stopPropagation()}>
          <h3>More like this</h3>
          <Masonry photos={related} />
        </section>
      )}
    </div>
  );
}
