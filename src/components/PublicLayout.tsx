import { useEffect, useState, type FormEvent } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useSearchParams } from "react-router";
import { CalendarPlus, House, LayoutGrid, MessageCircle, Search, Settings, Wallet, X } from "lucide-react";
import { useSiteState } from "../context/SiteData";
import { Logo, Monogram } from "./Logo";
import { PhotoModal } from "./PhotoModal";
import { WhatsAppIcon } from "./WhatsAppIcon";
import { whatsappLink } from "../lib/links";

const NAV = [
  { to: "/", label: "Home", short: "Home", icon: House, end: true },
  { to: "/explore", label: "Explore categories", short: "Explore", icon: LayoutGrid, end: false },
  { to: "/book", label: "Book a date", short: "Book", icon: CalendarPlus, end: false },
  { to: "/pay", label: "Make a payment", short: "Pay", icon: Wallet, end: false },
  { to: "/contact", label: "Contact us", short: "Contact", icon: MessageCircle, end: false },
];

function SearchBar() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [value, setValue] = useState(params.get("q") ?? "");

  useEffect(() => {
    setValue(params.get("q") ?? "");
  }, [params]);

  function submit(e: FormEvent) {
    e.preventDefault();
    const q = value.trim();
    const base = location.pathname.startsWith("/c/") ? location.pathname : "/";
    navigate(q ? `${base}?q=${encodeURIComponent(q)}` : base);
  }

  function clear() {
    setValue("");
    if (params.get("q")) navigate(location.pathname);
  }

  return (
    <form className="search" role="search" onSubmit={submit}>
      <Search size={20} aria-hidden="true" />
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder="Search weddings, birthdays, maternity…"
        aria-label="Search photos"
      />
      {value && (
        <button type="button" className="icon-btn search-clear" onClick={clear} aria-label="Clear search">
          <X size={18} />
        </button>
      )}
    </form>
  );
}

export function PublicLayout() {
  const { data, error, reload } = useSiteState();

  if (!data) {
    return (
      <div className="boot">
        {error ? (
          <div className="boot-error">
            <h1>We couldn't load the gallery</h1>
            <p>{error}</p>
            <button className="btn btn-primary" onClick={() => void reload()}>
              Try again
            </button>
          </div>
        ) : (
          <div className="boot-spinner" aria-label="Loading" />
        )}
      </div>
    );
  }

  const { settings } = data;

  return (
    <div className="shell">
      <aside className="rail" aria-label="Main">
        <Link to="/" className="rail-logo" aria-label={`${settings.name} home`}>
          <Monogram name={settings.name} />
        </Link>
        <nav className="rail-nav">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className="rail-link" aria-label={label} data-tip={label}>
              <Icon size={24} strokeWidth={2} />
            </NavLink>
          ))}
        </nav>
        <Link to="/admin" className="rail-link rail-bottom" aria-label="Studio admin" data-tip="Studio admin">
          <Settings size={24} />
        </Link>
      </aside>

      <div className="main">
        <header className="topbar">
          <Link to="/" className="topbar-logo" aria-label={`${settings.name} home`}>
            <Logo settings={settings} size="sm" />
          </Link>
          <SearchBar />
          <a
            className="icon-btn topbar-wa"
            href={whatsappLink(settings, `Hi ${settings.name}, I'd like to book a shoot.`)}
            target="_blank"
            rel="noreferrer"
            aria-label="Message us on WhatsApp"
            title="Message us on WhatsApp"
          >
            <WhatsAppIcon size={22} />
          </a>
          <Link to="/book" className="btn btn-primary topbar-book">
            Book now
          </Link>
        </header>

        <main className="content">
          <Outlet />
        </main>

        <footer className="site-footer">
          <Logo settings={settings} size="sm" />
          <p>
            {settings.location} · {settings.travelNote} · {settings.phone} · {settings.email}
          </p>
          <p className="muted">© {new Date().getFullYear()} {settings.name}. All photos are the property of {settings.name}.</p>
        </footer>
      </div>

      <nav className="tabbar" aria-label="Main">
        {NAV.map(({ to, short, icon: Icon, end }) => (
          <NavLink key={to} to={to} end={end} className="tabbar-link">
            <Icon size={22} />
            <span>{short}</span>
          </NavLink>
        ))}
      </nav>

      <PhotoModal />
    </div>
  );
}
