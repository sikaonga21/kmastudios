import { useEffect, useMemo, useState } from "react";
import { Heart, Search, Trash } from "lucide-react";
import type { AdminEngagement, PhotoComment } from "../../shared/types";
import { useToast } from "../context/Toast";
import { api } from "../lib/api";
import { formatDateTime, timeAgo } from "../lib/dates";
import { errorText, useAdmin } from "./context";

const TOP_LIKED = 6;

export function CommentsTab() {
  const { site } = useAdmin();
  const toast = useToast();
  const [data, setData] = useState<AdminEngagement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    api.admin.engagement().then(setData, (err) => setError(errorText(err)));
  }, []);

  const photoById = useMemo(() => new Map(site.photos.map((p) => [p.id, p])), [site.photos]);
  const categoryById = useMemo(() => new Map(site.categories.map((c) => [c.id, c])), [site.categories]);

  function photoLabel(photoId: string): string {
    const photo = photoById.get(photoId);
    if (!photo) return "Deleted photo";
    return photo.title || categoryById.get(photo.categoryId)?.name || "Photo";
  }

  if (error) {
    return (
      <div className="admin-page">
        <div className="panel empty-small">{error}</div>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="admin-page">
        <div className="panel empty-small">Loading…</div>
      </div>
    );
  }

  const likeCounts = Object.entries(data.likes);
  const totalLikes = likeCounts.reduce((sum, [, n]) => sum + n, 0);
  const topLiked = likeCounts
    .filter(([id]) => photoById.has(id))
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP_LIKED);

  const q = query.trim().toLowerCase();
  const list = data.comments.filter(
    (c) => !q || `${c.name} ${c.text} ${photoLabel(c.photoId)}`.toLowerCase().includes(q),
  );

  const stats = [
    { label: "Likes", value: totalLikes },
    { label: "Comments", value: data.comments.length },
    { label: "Photos liked", value: likeCounts.length },
  ];

  async function remove(comment: PhotoComment) {
    if (!window.confirm(`Delete this comment from ${comment.name}? This can't be undone.`)) return;
    setBusyId(comment.id);
    try {
      await api.admin.deleteComment(comment.id);
      setData((d) => d && { ...d, comments: d.comments.filter((c) => c.id !== comment.id) });
      toast("Comment deleted");
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="admin-page">
      <header className="admin-head">
        <div>
          <h1>Likes & comments</h1>
          <p>What clients say about your photos. Comments appear on the site straight away; delete any you don't want.</p>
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

      {topLiked.length > 0 && (
        <section className="panel">
          <h2 className="admin-section-title">Most liked</h2>
          <div className="top-liked">
            {topLiked.map(([id, likes]) => {
              const photo = photoById.get(id)!;
              return (
                <a key={id} className="top-liked-item" href={`/?photo=${id}`} target="_blank" rel="noreferrer">
                  <img src={photo.src} alt={photoLabel(id)} loading="lazy" />
                  <span className="top-liked-count">
                    <Heart size={14} fill="currentColor" /> {likes}
                  </span>
                </a>
              );
            })}
          </div>
        </section>
      )}

      <div className="toolbar">
        <h2 className="admin-section-title">Comments</h2>
        <label className="search search-sm">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            placeholder="Search name or words…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search comments"
          />
        </label>
      </div>

      {list.length === 0 ? (
        <div className="panel empty-small">
          {data.comments.length === 0
            ? "No comments yet. When clients comment on a photo, it shows up here."
            : "No comments match that search."}
        </div>
      ) : (
        <div className="admin-comments">
          {list.map((c) => {
            const photo = photoById.get(c.photoId);
            return (
              <article key={c.id} className="panel admin-comment">
                <a
                  className="admin-comment-photo"
                  href={`/?photo=${c.photoId}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Open ${photoLabel(c.photoId)}`}
                >
                  {photo && <img src={photo.src} alt="" loading="lazy" />}
                </a>
                <div className="admin-comment-main">
                  <p className="admin-comment-head">
                    <strong>{c.name}</strong>
                    <time dateTime={c.createdAt} title={formatDateTime(c.createdAt)}>
                      {timeAgo(c.createdAt)}
                    </time>
                    <span className="muted">on {photoLabel(c.photoId)}</span>
                  </p>
                  <p className="admin-comment-text">{c.text}</p>
                </div>
                <button
                  type="button"
                  className="icon-btn danger"
                  onClick={() => remove(c)}
                  disabled={busyId === c.id}
                  aria-label={`Delete comment from ${c.name}`}
                  title="Delete"
                >
                  <Trash size={18} />
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
