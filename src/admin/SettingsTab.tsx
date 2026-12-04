import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation } from "react-router";
import { ArrowDown, ArrowUp, Plus, Trash, Upload } from "lucide-react";
import type { PaymentMethod, StudioSettings } from "../../shared/types";
import { useToast } from "../context/Toast";
import { Logo } from "../components/Logo";
import { api, session } from "../lib/api";
import { errorText, useAdmin } from "./context";

type Draft = Omit<StudioSettings, "services" | "logoSrc" | "dailyCapacity"> & { services: string };

function toDraft(s: StudioSettings): Draft {
  const { logoSrc: _logo, dailyCapacity: _cap, ...rest } = s;
  return { ...rest, services: s.services.join(", ") };
}

function newMethod(): PaymentMethod {
  return {
    id: Math.random().toString(36).slice(2),
    kind: "mobile",
    provider: "",
    accountName: "",
    number: "",
    note: "",
    color: "#0E1E45",
  };
}

export function SettingsTab() {
  const { site, reloadSite } = useAdmin();
  const toast = useToast();
  const location = useLocation();
  const [draft, setDraft] = useState<Draft>(() => toDraft(site.settings));
  const [saving, setSaving] = useState(false);
  const logoInput = useRef<HTMLInputElement>(null);
  const saved = JSON.stringify(toDraft(site.settings));
  const dirty = JSON.stringify(draft) !== saved;

  useEffect(() => {
    setDraft(toDraft(site.settings));
  }, [saved]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: "smooth" });
  }, [location.hash]);

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft((d) => ({ ...d, [key]: value }));
  }

  function setMethod(index: number, patch: Partial<PaymentMethod>) {
    setDraft((d) => ({
      ...d,
      paymentMethods: d.paymentMethods.map((m, i) => (i === index ? { ...m, ...patch } : m)),
    }));
  }

  function moveMethod(index: number, step: number) {
    setDraft((d) => {
      const list = [...d.paymentMethods];
      const target = index + step;
      if (target < 0 || target >= list.length) return d;
      [list[index], list[target]] = [list[target], list[index]];
      return { ...d, paymentMethods: list };
    });
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api.admin.saveSettings({
        ...draft,
        services: draft.services
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      });
      await reloadSite();
      toast("Settings saved");
    } catch (err) {
      toast(errorText(err), "error");
    } finally {
      setSaving(false);
    }
  }

  async function uploadLogo(file: File) {
    try {
      await api.admin.uploadLogo(file, file.name);
      await reloadSite();
      toast("Logo updated");
    } catch (err) {
      toast(errorText(err), "error");
    }
  }

  async function removeLogo() {
    if (!window.confirm("Remove the uploaded logo? The lettered version will show instead.")) return;
    try {
      await api.admin.removeLogo();
      await reloadSite();
      toast("Logo removed");
    } catch (err) {
      toast(errorText(err), "error");
    }
  }

  return (
    <div className="admin-page">
      <header className="admin-head">
        <div>
          <h1>Settings</h1>
          <p>Studio details, contact numbers and payment options shown across the website.</p>
        </div>
      </header>

      <section className="panel settings-section">
        <h2>Logo</h2>
        <div className="logo-row">
          <div className="logo-preview">
            <Logo settings={site.settings} size="lg" />
          </div>
          <div className="logo-actions">
            <p className="muted">Use a PNG with a white or transparent background, at least 600 px wide.</p>
            <div className="row">
              <button type="button" className="btn btn-outline btn-sm" onClick={() => logoInput.current?.click()}>
                <Upload size={16} /> Upload logo
              </button>
              {site.settings.logoSrc && (
                <button type="button" className="btn btn-ghost btn-sm danger" onClick={removeLogo}>
                  Remove
                </button>
              )}
            </div>
            <input
              ref={logoInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void uploadLogo(file);
                e.target.value = "";
              }}
            />
          </div>
        </div>
      </section>

      <form onSubmit={save}>
        <section className="panel settings-section">
          <h2>Studio</h2>
          <div className="field-grid">
            <label className="field">
              <span>Studio name</span>
              <input value={draft.name} onChange={(e) => set("name", e.target.value)} required />
            </label>
            <label className="field">
              <span>Tagline (big headline on the home page)</span>
              <input value={draft.tagline} onChange={(e) => set("tagline", e.target.value)} />
            </label>
            <label className="field">
              <span>Location</span>
              <input value={draft.location} onChange={(e) => set("location", e.target.value)} />
            </label>
            <label className="field">
              <span>Travel note</span>
              <input value={draft.travelNote} onChange={(e) => set("travelNote", e.target.value)} />
            </label>
            <label className="field field-wide">
              <span>Services (separate with commas)</span>
              <input value={draft.services} onChange={(e) => set("services", e.target.value)} />
            </label>
          </div>
        </section>

        <section className="panel settings-section">
          <h2>Contact</h2>
          <div className="field-grid">
            <label className="field">
              <span>Phone</span>
              <input value={draft.phone} onChange={(e) => set("phone", e.target.value)} />
            </label>
            <label className="field">
              <span>WhatsApp number (with country code, e.g. 260963980042)</span>
              <input value={draft.whatsapp} onChange={(e) => set("whatsapp", e.target.value)} inputMode="numeric" />
            </label>
            <label className="field">
              <span>Email</span>
              <input type="email" value={draft.email} onChange={(e) => set("email", e.target.value)} />
            </label>
            <label className="field">
              <span>Instagram (link or @name)</span>
              <input value={draft.instagram} onChange={(e) => set("instagram", e.target.value)} />
            </label>
            <label className="field">
              <span>Facebook (link or page name)</span>
              <input value={draft.facebook} onChange={(e) => set("facebook", e.target.value)} />
            </label>
            <label className="field">
              <span>TikTok (link or @name)</span>
              <input value={draft.tiktok} onChange={(e) => set("tiktok", e.target.value)} />
            </label>
          </div>
        </section>

        <section className="panel settings-section">
          <h2>Payments</h2>
          <label className="field">
            <span>Deposit message (shown after booking and on the payments page)</span>
            <textarea rows={3} value={draft.depositNote} onChange={(e) => set("depositNote", e.target.value)} />
          </label>

          <div className="pm-list">
            {draft.paymentMethods.map((m, i) => (
              <div key={m.id} className="pm-row">
                <label className="pm-color" title="Badge colour">
                  <input type="color" value={m.color} onChange={(e) => setMethod(i, { color: e.target.value })} aria-label="Badge colour" />
                </label>
                <label className="field">
                  <span>Provider</span>
                  <input value={m.provider} onChange={(e) => setMethod(i, { provider: e.target.value })} placeholder="e.g. MTN Mobile Money" />
                </label>
                <label className="field">
                  <span>Type</span>
                  <select value={m.kind} onChange={(e) => setMethod(i, { kind: e.target.value as PaymentMethod["kind"] })}>
                    <option value="mobile">Mobile money</option>
                    <option value="bank">Bank account</option>
                  </select>
                </label>
                <label className="field">
                  <span>Account name</span>
                  <input value={m.accountName} onChange={(e) => setMethod(i, { accountName: e.target.value })} />
                </label>
                <label className="field">
                  <span>Number</span>
                  <input value={m.number} onChange={(e) => setMethod(i, { number: e.target.value })} />
                </label>
                <label className="field">
                  <span>Note</span>
                  <input value={m.note} onChange={(e) => setMethod(i, { note: e.target.value })} placeholder="e.g. ZMW account" />
                </label>
                <div className="pm-actions">
                  <button type="button" className="icon-btn" onClick={() => moveMethod(i, -1)} disabled={i === 0} aria-label="Move up">
                    <ArrowUp size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => moveMethod(i, 1)}
                    disabled={i === draft.paymentMethods.length - 1}
                    aria-label="Move down"
                  >
                    <ArrowDown size={16} />
                  </button>
                  <button
                    type="button"
                    className="icon-btn danger"
                    onClick={() => set("paymentMethods", draft.paymentMethods.filter((_, j) => j !== i))}
                    aria-label={`Remove ${m.provider || "payment option"}`}
                  >
                    <Trash size={16} />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <button type="button" className="btn btn-outline btn-sm" onClick={() => set("paymentMethods", [...draft.paymentMethods, newMethod()])}>
            <Plus size={16} /> Add payment option
          </button>
        </section>

        <div className={`save-bar${dirty ? " show" : ""}`}>
          <span>You have unsaved changes</span>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDraft(toDraft(site.settings))}>
            Undo
          </button>
          <button className="btn btn-gold" disabled={!dirty || saving}>
            {saving ? "Saving…" : "Save settings"}
          </button>
        </div>
      </form>

      <PasswordForm />
    </div>
  );
}

function PasswordForm() {
  const { passwordChanged } = useAdmin();
  const toast = useToast();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (next.length < 8) return setError("Use at least 8 characters.");
    if (next !== confirm) return setError("The new passwords don't match.");
    try {
      const { token } = await api.admin.changePassword(current, next);
      session.set(token);
      passwordChanged();
      setCurrent("");
      setNext("");
      setConfirm("");
      toast("Password changed");
    } catch (err) {
      setError(errorText(err));
    }
  }

  return (
    <form id="password" className="panel settings-section" onSubmit={submit}>
      <h2>Admin password</h2>
      <p className="muted">Changing it signs out every other device.</p>
      <div className="field-grid">
        <label className="field">
          <span>Current password</span>
          <input type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
        </label>
        <span />
        <label className="field">
          <span>New password</span>
          <input type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required />
        </label>
        <label className="field">
          <span>Repeat new password</span>
          <input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
        </label>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button className="btn btn-primary btn-sm">Change password</button>
    </form>
  );
}
