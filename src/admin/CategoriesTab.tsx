import { useEffect, useRef, useState, type DragEvent, type FormEvent } from "react";
import { Link } from "react-router";
import { ArrowDown, ArrowUp, Eye, EyeOff, ImagePlus, Info, Plus, Star, Trash } from "lucide-react";
import type { Category, Photo } from "../../shared/types";
import { CATEGORY_ICONS, type CategoryIcon } from "../../shared/icons";
import { CategoryIconGlyph, CategorySwatch } from "../components/CategorySwatch";
import { useToast } from "../context/Toast";
import { api } from "../lib/api";
import { prepareImage } from "../lib/images";
import { errorText, useAdmin } from "./context";

export function CategoriesTab() {
  const { site, reloadSite } = useAdmin();
  const toast = useToast();
  const [selectedId, setSelectedId] = useState<string | null>(site.categories[0]?.id ?? null);
  const [newName, setNewName] = useState("");
  const selected = site.categories.find((c) => c.id === selectedId) ?? site.categories[0];
  const sampleCount = site.photos.filter((p) => p.sample).length;

  async function add(e: FormEvent) {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    try {
      const category = await api.admin.createCategory(name, "");
      await reloadSite();
      setSelectedId(category.id);
      setNewName("");
      toast(`"${category.name}" added`);
    } catch (err) {
      toast(errorText(err), "error");
    }
  }

  async function move(index: number, step: number) {
    const ids = site.categories.map((c) => c.id);
    const target = index + step;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target], ids[index]];
    try {
      await api.admin.reorderCategories(ids);
      await reloadSite();
    } catch (err) {
      toast(errorText(err), "error");
    }
  }

  async function removeSamples() {
    if (!window.confirm(`Remove all ${sampleCount} sample tiles from the website?`)) return;
    try {
      await api.admin.removeSamples();
      await reloadSite();
      toast("Sample tiles removed");
    } catch (err) {
      toast(errorText(err), "error");
    }
  }

  return (
    <div className="admin-page">
      <header className="admin-head">
        <div>
          <h1>Categories & photos</h1>
          <p>Add, rename, hide and reorder categories, and upload photos into each one.</p>
        </div>
      </header>

      {sampleCount > 0 && (
        <div className="banner info">
          <Info size={18} />
          <span>
            {sampleCount} sample tiles are showing on your website. Upload your own photos, then remove the samples.
          </span>
          <button className="btn btn-outline btn-sm" onClick={removeSamples}>
            Remove all samples
          </button>
        </div>
      )}

      <div className="cat-layout">
        <aside className="panel cat-list">
          <form className="cat-add" onSubmit={add}>
            <input placeholder="New category name" value={newName} onChange={(e) => setNewName(e.target.value)} aria-label="New category name" />
            <button className="btn btn-primary btn-sm" disabled={!newName.trim()}>
              <Plus size={16} /> Add
            </button>
          </form>
          <ul>
            {site.categories.map((c, i) => {
              const count = site.photos.filter((p) => p.categoryId === c.id).length;
              return (
                <li key={c.id} className={c.id === selected?.id ? "active" : ""}>
                  <button type="button" className="cat-item" onClick={() => setSelectedId(c.id)}>
                    <CategorySwatch category={c} size={30} />
                    <span className="cat-item-name">
                      {c.name}
                      {!c.visible && <EyeOff size={14} aria-label="hidden" />}
                    </span>
                    <span className="cat-item-count">{count}</span>
                  </button>
                  <div className="cat-move">
                    <button type="button" className="icon-btn" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${c.name} up`}>
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn"
                      onClick={() => move(i, 1)}
                      disabled={i === site.categories.length - 1}
                      aria-label={`Move ${c.name} down`}
                    >
                      <ArrowDown size={14} />
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        </aside>

        {selected ? (
          <CategoryEditor key={selected.id} category={selected} onDeleted={() => setSelectedId(null)} />
        ) : (
          <div className="panel empty-small">Add your first category to start uploading photos.</div>
        )}
      </div>
    </div>
  );
}

function CategoryEditor({ category, onDeleted }: { category: Category; onDeleted: () => void }) {
  const { site, reloadSite } = useAdmin();
  const toast = useToast();
  const [name, setName] = useState(category.name);
  const [description, setDescription] = useState(category.description);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const photos = site.photos.filter((p) => p.categoryId === category.id);
  const dirty = name.trim() !== category.name || description.trim() !== category.description;

  useEffect(() => {
    setName(category.name);
    setDescription(category.description);
  }, [category.name, category.description]);

  async function save(e: FormEvent) {
    e.preventDefault();
    try {
      await api.admin.updateCategory(category.id, { name: name.trim(), description: description.trim() });
      await reloadSite();
      toast("Category saved");
    } catch (err) {
      toast(errorText(err), "error");
    }
  }

  async function setIcon(icon: CategoryIcon) {
    if (icon === category.icon) return;
    try {
      await api.admin.updateCategory(category.id, { icon });
      await reloadSite();
      toast("Icon updated");
    } catch (err) {
      toast(errorText(err), "error");
    }
  }

  async function toggleVisible() {
    try {
      await api.admin.updateCategory(category.id, { visible: !category.visible });
      await reloadSite();
      toast(category.visible ? "Hidden from the website" : "Showing on the website");
    } catch (err) {
      toast(errorText(err), "error");
    }
  }

  async function remove() {
    const message = photos.length
      ? `Delete "${category.name}" and its ${photos.length} photo${photos.length === 1 ? "" : "s"}? This can't be undone.`
      : `Delete "${category.name}"?`;
    if (!window.confirm(message)) return;
    try {
      await api.admin.deleteCategory(category.id);
      onDeleted();
      await reloadSite();
      toast("Category deleted");
    } catch (err) {
      toast(errorText(err), "error");
    }
  }

  async function upload(files: FileList | File[]) {
    const list = [...files].filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    if (!list.length) {
      toast("Choose image files (JPG, PNG or WebP).", "error");
      return;
    }
    setProgress({ done: 0, total: list.length });
    let failed = 0;
    for (const [i, file] of list.entries()) {
      try {
        const img = await prepareImage(file);
        await api.admin.uploadPhoto(category.id, img.blob, img.name, img.width, img.height);
      } catch (err) {
        failed++;
        toast(errorText(err), "error");
      }
      setProgress({ done: i + 1, total: list.length });
    }
    setProgress(null);
    await reloadSite();
    const ok = list.length - failed;
    if (ok) toast(`${ok} photo${ok === 1 ? "" : "s"} uploaded${failed ? `, ${failed} failed` : ""}`);
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    if (e.dataTransfer.files.length) void upload(e.dataTransfer.files);
  }

  return (
    <section className="panel cat-editor">
      <form className="cat-form" onSubmit={save}>
        <div className="field-grid">
          <label className="field">
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60} />
          </label>
          <div className="field">
            <span>On the website</span>
            <button type="button" className={`toggle${category.visible ? " on" : ""}`} onClick={toggleVisible} aria-pressed={category.visible}>
              {category.visible ? <Eye size={16} /> : <EyeOff size={16} />}
              {category.visible ? "Showing" : "Hidden"}
            </button>
          </div>
          <label className="field field-wide">
            <span>Description</span>
            <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} maxLength={300} />
          </label>
          <div className="field field-wide">
            <span>Icon (shown on the booking form)</span>
            <div className="icon-picker" role="radiogroup" aria-label="Category icon">
              <CategorySwatch category={category} size={44} />
              <div className="icon-options">
                {CATEGORY_ICONS.map((icon) => (
                  <button
                    key={icon}
                    type="button"
                    role="radio"
                    aria-checked={category.icon === icon}
                    aria-label={icon}
                    title={icon}
                    className={`icon-option${category.icon === icon ? " selected" : ""}`}
                    onClick={() => setIcon(icon)}
                  >
                    <CategoryIconGlyph icon={icon} size={18} />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
        <div className="cat-form-actions">
          <button className="btn btn-primary btn-sm" disabled={!dirty || !name.trim()}>
            Save changes
          </button>
          <Link to={`/c/${category.slug}`} className="btn btn-ghost btn-sm">
            View on website
          </Link>
          <button type="button" className="btn btn-ghost btn-sm danger" onClick={remove}>
            <Trash size={16} /> Delete category
          </button>
        </div>
      </form>

      <div
        className={`dropzone${dragging ? " dragging" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <ImagePlus size={28} />
        {progress ? (
          <>
            <strong>
              Uploading {progress.done} of {progress.total}…
            </strong>
            <div className="progress">
              <span style={{ width: `${(progress.done / progress.total) * 100}%` }} />
            </div>
          </>
        ) : (
          <>
            <strong>Drag photos here</strong>
            <span className="muted">or</span>
            <button type="button" className="btn btn-outline btn-sm" onClick={() => fileInput.current?.click()}>
              Choose photos
            </button>
            <span className="fine">Large photos are resized automatically. You can pick many at once.</span>
          </>
        )}
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files) void upload(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      <h3 className="cat-photos-title">
        {photos.length} photo{photos.length === 1 ? "" : "s"} in {category.name}
      </h3>
      <div className="admin-photos">
        {photos.map((p) => (
          <PhotoTile key={p.id} photo={p} isCover={category.coverPhotoId === p.id} />
        ))}
      </div>
    </section>
  );
}

function PhotoTile({ photo, isCover }: { photo: Photo; isCover: boolean }) {
  const { site, reloadSite } = useAdmin();
  const toast = useToast();
  const [title, setTitle] = useState(photo.title);

  async function act(action: () => Promise<unknown>, success: string) {
    try {
      await action();
      await reloadSite();
      toast(success);
    } catch (err) {
      toast(errorText(err), "error");
    }
  }

  return (
    <div className="admin-photo">
      <div className="admin-photo-img" style={{ aspectRatio: "1" }}>
        <img src={photo.src} alt={photo.title || "Photo"} loading="lazy" />
        <div className="admin-photo-badges">
          {photo.sample && <span className="badge">Sample</span>}
          {isCover && <span className="badge badge-gold">Cover</span>}
        </div>
      </div>
      <input
        className="admin-photo-title"
        placeholder="Add a caption"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        onBlur={() => {
          if (title.trim() !== photo.title) void act(() => api.admin.updatePhoto(photo.id, { title: title.trim() }), "Caption saved");
        }}
        aria-label="Caption"
      />
      <div className="admin-photo-actions">
        <button
          type="button"
          className={`icon-btn${isCover ? " gold" : ""}`}
          title={isCover ? "This is the cover" : "Use as the category cover"}
          aria-label="Use as the category cover"
          onClick={() =>
            act(
              () => api.admin.updateCategory(photo.categoryId, { coverPhotoId: isCover ? null : photo.id }),
              isCover ? "Cover removed" : "Cover updated",
            )
          }
        >
          <Star size={18} fill={isCover ? "currentColor" : "none"} />
        </button>
        <select
          aria-label="Move to another category"
          value={photo.categoryId}
          onChange={(e) => act(() => api.admin.updatePhoto(photo.id, { categoryId: e.target.value }), "Photo moved")}
        >
          {site.categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="icon-btn danger"
          aria-label="Delete photo"
          title="Delete photo"
          onClick={() => {
            if (window.confirm("Delete this photo?")) void act(() => api.admin.deletePhoto(photo.id), "Photo deleted");
          }}
        >
          <Trash size={18} />
        </button>
      </div>
    </div>
  );
}
