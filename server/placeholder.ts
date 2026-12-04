import { DEFAULT_CATEGORIES } from "./seed.js";

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function escapeXml(text: string): string {
  return text.replace(/[<>&"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

/** A soft, on-brand sample tile shown until real photos are uploaded. */
export function renderPlaceholder(slug: string, index: string, width: number, height: number): string {
  const category = DEFAULT_CATEGORIES.find((c) => c.slug === slug);
  const [light, deep] = category?.tones ?? ["#EDEDED", "#9A9A9A"];
  const label = category?.name ?? "KMA Studios";
  const rand = random(hash(`${slug}-${index}`));
  const flip = rand() > 0.5;
  const from = flip ? deep : light;
  const to = flip ? light : deep;
  const ink = "#FFFFFF";

  const blobs = Array.from({ length: 6 }, () => {
    const cx = Math.round(rand() * width);
    const cy = Math.round(rand() * height);
    const r = Math.round(width * (0.15 + rand() * 0.35));
    const white = rand() > 0.5;
    const fill = white ? "#FFFFFF" : deep;
    const opacity = (white ? 0.12 + rand() * 0.18 : 0.2 + rand() * 0.3).toFixed(2);
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" opacity="${opacity}"/>`;
  }).join("");

  const cx = width / 2;
  const cy = height / 2 - 20;

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${from}"/>
      <stop offset="1" stop-color="${to}"/>
    </linearGradient>
    <filter id="b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="${Math.round(width / 12)}"/></filter>
    <filter id="soft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="40"/></filter>
    <linearGradient id="shade" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0.55" stop-color="#000" stop-opacity="0"/>
      <stop offset="1" stop-color="#000" stop-opacity="0.28"/>
    </linearGradient>
  </defs>
  <rect width="100%" height="100%" fill="url(#g)"/>
  <g filter="url(#b)">${blobs}</g>
  <rect width="100%" height="100%" fill="url(#shade)"/>
  <ellipse cx="${cx}" cy="${cy + 40}" rx="${Math.round(width * 0.42)}" ry="110" fill="#000" opacity="0.22" filter="url(#soft)"/>
  <g transform="translate(${cx} ${cy})" fill="none" stroke="${ink}" stroke-opacity="0.9" stroke-width="3" stroke-linejoin="round">
    <rect x="-42" y="-28" width="84" height="60" rx="12"/>
    <path d="M-18 -28 l8 -12 h20 l8 12"/>
    <circle cx="0" cy="2" r="17"/>
  </g>
  <text x="50%" y="${cy + 78}" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="${Math.round(width / 15)}" fill="${ink}">${escapeXml(label)}</text>
  <text x="50%" y="${cy + 108}" text-anchor="middle" font-family="Arial, sans-serif" font-size="${Math.round(width / 46)}" letter-spacing="4" fill="${ink}" fill-opacity="0.85">SAMPLE · YOUR PHOTO HERE</text>
</svg>`;
}
