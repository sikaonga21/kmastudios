import type { StudioSettings } from "../../shared/types";

/**
 * The studio logo. Shows the uploaded logo image when there is one,
 * otherwise a lettered version of the KMA Studios mark.
 */
export function Logo({ settings, size = "md" }: { settings: StudioSettings; size?: "sm" | "md" | "lg" }) {
  if (settings.logoSrc) {
    return <img className={`logo-img logo-${size}`} src={settings.logoSrc} alt={settings.name} />;
  }
  const [first, ...rest] = settings.name.trim().split(/\s+/);
  const script = first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
  const sans = rest.join(" ").toUpperCase();
  return (
    <span className={`wordmark wordmark-${size}`} role="img" aria-label={settings.name}>
      <span className="wordmark-script">{script}</span>
      {sans && (
        <span className="wordmark-sans">
          {sans}.<span className="wordmark-c">©</span>
        </span>
      )}
    </span>
  );
}

/** Round monogram used in the slim sidebar, like an app icon. */
export function Monogram({ name }: { name: string }) {
  return (
    <span className="monogram" aria-hidden="true">
      {name.trim().charAt(0).toUpperCase()}
    </span>
  );
}
