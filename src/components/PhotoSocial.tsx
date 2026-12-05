import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { Heart, LoaderCircle, MessageCircle } from "lucide-react";
import type { PhotoSocial, PublicComment } from "../../shared/types";
import { useToast } from "../context/Toast";
import { api } from "../lib/api";
import { formatDateTime, timeAgo } from "../lib/dates";
import { commentName } from "../lib/visitor";

const COMMENT_INPUT_ID = "viewer-comment-text";
/** Comments shown before "View all". */
const PREVIEW = 3;

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : "Something went wrong.";
}

function compact(n: number): string {
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(n);
}

export interface PhotoSocialState {
  data: PhotoSocial | null;
  error: string | null;
  retry: () => void;
  toggleLike: () => void;
  addComment: (comment: PublicComment) => void;
  removeComment: (id: string) => void;
}

/** Loads the likes and comments of the photo in the viewer, and keeps them up to date. */
export function usePhotoSocial(photoId: string): PhotoSocialState {
  const toast = useToast();
  const [data, setData] = useState<PhotoSocial | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const current = useRef(photoId);
  current.current = photoId;
  // Likes are sent one after another, so the server ends up with the last tap.
  const likeQueue = useRef<Promise<unknown>>(Promise.resolve());
  const likeSeq = useRef(0);

  useEffect(() => {
    let live = true;
    setData(null);
    setError(null);
    api.photoSocial(photoId).then(
      (social) => live && setData(social),
      (err) => live && setError(errorText(err)),
    );
    return () => {
      live = false;
    };
  }, [photoId, attempt]);

  const toggleLike = useCallback(() => {
    if (!data) return;
    const id = photoId;
    const liked = !data.liked;
    const seq = ++likeSeq.current;
    const shift = (d: PhotoSocial, on: boolean): PhotoSocial => ({
      ...d,
      liked: on,
      likes: Math.max(0, d.likes + (on ? 1 : -1)),
    });
    setData((d) => d && shift(d, liked));
    likeQueue.current = likeQueue.current
      .then(() => api.like(id, liked))
      .then(
        (result) => {
          if (current.current === id && likeSeq.current === seq) {
            setData((d) => d && { ...d, likes: result.likes, liked: result.liked });
          }
        },
        (err) => {
          if (current.current !== id || likeSeq.current !== seq) return;
          setData((d) => d && shift(d, !liked));
          toast(errorText(err), "error");
        },
      );
  }, [data, photoId, toast]);

  const addComment = useCallback((comment: PublicComment) => {
    if (current.current !== comment.photoId) return;
    setData((d) => d && { ...d, comments: [...d.comments, comment] });
  }, []);

  const removeComment = useCallback((id: string) => {
    setData((d) => d && { ...d, comments: d.comments.filter((c) => c.id !== id) });
  }, []);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  return { data, error, retry, toggleLike, addComment, removeComment };
}

/** Heart and speech-bubble buttons for the viewer's action row. */
export function SocialButtons({ social }: { social: PhotoSocialState }) {
  const { data, toggleLike } = social;
  const liked = data?.liked ?? false;
  const comments = data?.comments.length ?? 0;

  return (
    <>
      <button
        type="button"
        className={`social-btn like-btn${liked ? " liked" : ""}`}
        onClick={toggleLike}
        disabled={!data}
        aria-pressed={liked}
        aria-label={liked ? "Unlike this photo" : "Like this photo"}
        title={liked ? "Unlike" : "Like"}
      >
        <Heart size={20} fill={liked ? "currentColor" : "none"} />
        {data && data.likes > 0 && <span>{compact(data.likes)}</span>}
      </button>
      <button
        type="button"
        className="social-btn"
        onClick={() => document.getElementById(COMMENT_INPUT_ID)?.focus()}
        aria-label="Write a comment"
        title="Comment"
      >
        <MessageCircle size={20} />
        {comments > 0 && <span>{compact(comments)}</span>}
      </button>
    </>
  );
}

/** The comments under a photo, with the form to add one. Give it key={photoId}. */
export function Comments({ photoId, social }: { photoId: string; social: PhotoSocialState }) {
  const { data, error, retry, addComment, removeComment } = social;
  const toast = useToast();
  const [showAll, setShowAll] = useState(false);
  const [name, setName] = useState(() => commentName.get());
  const [text, setText] = useState("");
  const [website, setWebsite] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);

  const comments = data?.comments ?? [];
  const hidden = showAll ? 0 : Math.max(0, comments.length - PREVIEW);
  const shown = comments.slice(hidden);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanText = text.trim();
    if (!cleanName) return setFormError("Please add your name.");
    if (!cleanText) return setFormError("Write your comment first.");
    setBusy(true);
    setFormError(null);
    try {
      const comment = await api.comment(photoId, { name: cleanName, text: cleanText, website });
      commentName.set(cleanName);
      addComment(comment);
      setText("");
      setShowAll(true);
      toast("Comment posted");
    } catch (err) {
      setFormError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  async function remove(comment: PublicComment) {
    if (!window.confirm("Delete your comment?")) return;
    setDeleting(comment.id);
    try {
      await api.deleteComment(photoId, comment.id);
      removeComment(comment.id);
      toast("Comment deleted");
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setDeleting(null);
    }
  }

  return (
    <section className="comments" aria-labelledby="comments-title">
      <h3 id="comments-title" className="comments-title">
        Comments
        {comments.length > 0 && <span className="comments-count">{comments.length}</span>}
      </h3>

      {error ? (
        <p className="comments-note">
          Couldn't load the comments.{" "}
          <button type="button" className="link-btn" onClick={retry}>
            Try again
          </button>
        </p>
      ) : !data ? (
        <p className="comments-note">
          <LoaderCircle size={16} className="spin" /> Loading comments…
        </p>
      ) : comments.length === 0 ? (
        <p className="comments-note">No comments yet. Be the first to say something nice.</p>
      ) : (
        <>
          {hidden > 0 && (
            <button type="button" className="link-btn comments-more" onClick={() => setShowAll(true)}>
              View all {comments.length} comments
            </button>
          )}
          <ul className="comments-list">
            {shown.map((c) => (
              <li key={c.id} className="comment">
                <span className="comment-avatar" aria-hidden="true">
                  {c.name.trim().charAt(0).toUpperCase() || "?"}
                </span>
                <div className="comment-body">
                  <p className="comment-head">
                    <strong>{c.name}</strong>
                    <time dateTime={c.createdAt} title={formatDateTime(c.createdAt)}>
                      {timeAgo(c.createdAt)}
                    </time>
                    {c.mine && (
                      <button
                        type="button"
                        className="link-btn comment-delete"
                        onClick={() => remove(c)}
                        disabled={deleting === c.id}
                      >
                        Delete
                      </button>
                    )}
                  </p>
                  <p className="comment-text">{c.text}</p>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <form className="comment-form" onSubmit={submit}>
        <input
          className="comment-input"
          aria-label="Your name"
          placeholder="Your name"
          autoComplete="name"
          maxLength={40}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <div className="comment-compose">
          <textarea
            id={COMMENT_INPUT_ID}
            className="comment-input"
            aria-label="Your comment"
            placeholder="Add a comment…"
            rows={2}
            maxLength={500}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button className="btn btn-primary btn-sm" disabled={busy || !text.trim() || !name.trim()}>
            {busy ? "Posting…" : "Post"}
          </button>
        </div>
        <div className="hp" aria-hidden="true">
          <label>
            Website
            <input tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
          </label>
        </div>
        {formError && (
          <p className="form-error" role="alert">
            {formError}
          </p>
        )}
      </form>
    </section>
  );
}
