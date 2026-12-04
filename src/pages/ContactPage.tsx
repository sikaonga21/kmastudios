import { useEffect } from "react";
import { Link } from "react-router";
import { AtSign, CalendarPlus, Mail, MapPin, Phone, Plane } from "lucide-react";
import { useSite } from "../context/SiteData";
import { Logo } from "../components/Logo";
import { WhatsAppIcon } from "../components/WhatsAppIcon";
import { mailLink, telLink, whatsappLink } from "../lib/links";

const SOCIAL_BASE: Record<string, string> = {
  Instagram: "https://instagram.com/",
  Facebook: "https://facebook.com/",
  TikTok: "https://tiktok.com/@",
};

function socialUrl(network: string, value: string): string {
  if (/^https?:\/\//i.test(value)) return value;
  return SOCIAL_BASE[network] + value.replace(/^@/, "");
}

export function ContactPage() {
  const { settings } = useSite();

  useEffect(() => {
    document.title = `Contact · ${settings.name}`;
  }, [settings.name]);

  const socials = [
    ["Instagram", settings.instagram],
    ["Facebook", settings.facebook],
    ["TikTok", settings.tiktok],
  ].filter(([, value]) => value);

  return (
    <div className="narrow">
      <section className="panel contact-card">
        <Logo settings={settings} size="lg" />
        <p className="contact-tagline">{settings.tagline}</p>
        <p className="eyebrow center">
          <MapPin size={16} /> {settings.location}
          <span className="sep" />
          <Plane size={16} /> {settings.travelNote}
        </p>
        <div className="tags">
          {settings.services.map((s) => (
            <span key={s} className="tag">
              {s}
            </span>
          ))}
        </div>

        <div className="contact-list">
          <a className="contact-row" href={telLink(settings.phone)}>
            <span className="contact-icon">
              <Phone size={20} />
            </span>
            <span>
              <strong>Call us</strong>
              {settings.phone}
            </span>
          </a>
          <a
            className="contact-row"
            href={whatsappLink(settings, `Hi ${settings.name}, I'd like to book a shoot.`)}
            target="_blank"
            rel="noreferrer"
          >
            <span className="contact-icon wa">
              <WhatsAppIcon size={20} />
            </span>
            <span>
              <strong>WhatsApp / DM</strong>
              Quickest way to reach us
            </span>
          </a>
          <a className="contact-row" href={mailLink(settings.email, "Booking enquiry")}>
            <span className="contact-icon">
              <Mail size={20} />
            </span>
            <span>
              <strong>Email</strong>
              {settings.email}
            </span>
          </a>
          {socials.map(([network, value]) => (
            <a key={network} className="contact-row" href={socialUrl(network, value)} target="_blank" rel="noreferrer">
              <span className="contact-icon">
                <AtSign size={20} />
              </span>
              <span>
                <strong>{network}</strong>
                {value.replace(/^https?:\/\/(www\.)?/i, "")}
              </span>
            </a>
          ))}
        </div>

        <Link to="/book" className="btn btn-primary btn-lg">
          <CalendarPlus size={18} /> Book to secure your date
        </Link>
      </section>
    </div>
  );
}
