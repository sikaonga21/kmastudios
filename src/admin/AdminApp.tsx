import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, Navigate, NavLink, Route, Routes } from "react-router";
import { CalendarDays, ExternalLink, Images, Inbox, Lock, LogOut, MessageCircle, Settings } from "lucide-react";
import type { AdminSession, Booking, SiteData } from "../../shared/types";
import { useSiteState } from "../context/SiteData";
import { Logo } from "../components/Logo";
import { api, session, setSignedOutHandler } from "../lib/api";
import { todayISO } from "../lib/dates";
import { AdminContext, errorText, type AdminState } from "./context";
import { BookingsTab } from "./BookingsTab";
import { CalendarTab } from "./CalendarTab";
import { CategoriesTab } from "./CategoriesTab";
import { CommentsTab } from "./CommentsTab";
import { SettingsTab } from "./SettingsTab";

export function AdminApp() {
  const [token, setToken] = useState(() => session.get());

  useEffect(() => {
    setSignedOutHandler(() => setToken(null));
    return () => setSignedOutHandler(() => {});
  }, []);

  useEffect(() => {
    document.title = "Studio admin";
  }, []);

  if (!token) {
    return (
      <AdminLogin
        onSignedIn={(t) => {
          session.set(t);
          setToken(t);
        }}
      />
    );
  }
  return (
    <AdminShell
      onSignOut={() => {
        session.clear();
        setToken(null);
      }}
    />
  );
}

function AdminLogin({ onSignedIn }: { onSignedIn: (token: string) => void }) {
  const { data } = useSiteState();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { token } = await api.admin.login(password);
      onSignedIn(token);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <form className="panel login-card" onSubmit={submit}>
        {data && <Logo settings={data.settings} size="md" />}
        <h1>Studio admin</h1>
        <p className="muted">Sign in to manage bookings, dates and photos.</p>
        <label className="field">
          <span>Password</span>
          <input
            type="password"
            autoFocus
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button className="btn btn-primary btn-lg btn-block" disabled={busy || !password}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
        <Link to="/" className="fine">
          ← Back to the website
        </Link>
      </form>
    </div>
  );
}

function AdminShell({ onSignOut }: { onSignOut: () => void }) {
  const { reload: reloadPublic } = useSiteState();
  const [site, setSite] = useState<SiteData | null>(null);
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [me, setMe] = useState<AdminSession | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reloadSite = useCallback(async () => {
    setSite(await api.admin.site());
    void reloadPublic();
  }, [reloadPublic]);

  const reloadBookings = useCallback(async () => {
    setBookings(await api.admin.bookings());
  }, []);

  useEffect(() => {
    Promise.all([
      api.admin.site().then(setSite),
      api.admin.bookings().then(setBookings),
      api.admin.me().then(setMe),
    ]).catch((err) => setError(errorText(err)));
  }, []);

  const value = useMemo<AdminState | null>(
    () =>
      site && bookings
        ? {
            site,
            bookings,
            setBookings,
            reloadSite,
            reloadBookings,
            passwordChanged: () => setMe({ usingDefaultPassword: false }),
          }
        : null,
    [site, bookings, reloadSite, reloadBookings],
  );

  if (error) {
    return (
      <div className="boot">
        <div className="boot-error">
          <h1>Couldn't open the admin panel</h1>
          <p>{error}</p>
          <button className="btn btn-primary" onClick={() => window.location.reload()}>
            Try again
          </button>
        </div>
      </div>
    );
  }
  if (!value) {
    return (
      <div className="boot">
        <div className="boot-spinner" aria-label="Loading" />
      </div>
    );
  }

  const today = todayISO();
  const pending = value.bookings.filter((b) => b.status === "pending" && b.date >= today).length;

  return (
    <AdminContext.Provider value={value}>
      <div className="admin">
        <aside className="admin-nav">
          <Link to="/admin" className="admin-brand">
            <Logo settings={value.site.settings} size="sm" />
            <span className="admin-brand-label">Studio admin</span>
          </Link>
          <nav>
            <NavLink end to="/admin">
              <Inbox size={20} /> Bookings
              {pending > 0 && <span className="count">{pending}</span>}
            </NavLink>
            <NavLink to="/admin/calendar">
              <CalendarDays size={20} /> Calendar
            </NavLink>
            <NavLink to="/admin/categories">
              <Images size={20} /> Categories & photos
            </NavLink>
            <NavLink to="/admin/comments">
              <MessageCircle size={20} /> Likes & comments
            </NavLink>
            <NavLink to="/admin/settings">
              <Settings size={20} /> Settings
            </NavLink>
          </nav>
          <div className="admin-nav-bottom">
            <Link to="/">
              <ExternalLink size={18} /> View website
            </Link>
            <button type="button" onClick={onSignOut}>
              <LogOut size={18} /> Sign out
            </button>
          </div>
        </aside>

        <main className="admin-main">
          {me?.usingDefaultPassword && (
            <div className="banner warn">
              <Lock size={18} />
              <span>You're still using the default admin password. Anyone who knows it can change your site.</span>
              <Link to="/admin/settings#password" className="btn btn-sm btn-primary">
                Change it now
              </Link>
            </div>
          )}
          <Routes>
            <Route index element={<BookingsTab />} />
            <Route path="calendar" element={<CalendarTab />} />
            <Route path="categories" element={<CategoriesTab />} />
            <Route path="comments" element={<CommentsTab />} />
            <Route path="settings" element={<SettingsTab />} />
            <Route path="*" element={<Navigate to="/admin" replace />} />
          </Routes>
        </main>
      </div>
    </AdminContext.Provider>
  );
}
