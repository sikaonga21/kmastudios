type RGB = [number, number, number];

function parse(hex: string): RGB {
  const n = parseInt(hex.replace("#", "").slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(rgb: RGB): string {
  return "#" + rgb.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("");
}

function luminance([r, g, b]: RGB): number {
  const [R, G, B] = [r, g, b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * R + 0.7152 * G + 0.0722 * B;
}

function contrast(a: RGB, b: RGB): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function mix(a: RGB, b: RGB, amount: number): RGB {
  return [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * amount) as RGB;
}

/**
 * Colours for a category's round icon badge: a soft gradient in the lighter
 * tone, with the icon in the deeper tone, darkened until it stands out.
 */
export function swatchColors(tones: [string, string]): { background: string; color: string } {
  const a = parse(tones[0]);
  const b = parse(tones[1]);
  const [light, dark] = luminance(a) >= luminance(b) ? [a, b] : [b, a];
  const end = mix(light, dark, 0.28);
  let icon = dark;
  for (let i = 0; i < 12 && contrast(icon, end) < 3.4; i++) icon = mix(icon, [0, 0, 0], 0.15);
  return {
    background: `linear-gradient(135deg, ${toHex(light)}, ${toHex(end)})`,
    color: toHex(icon),
  };
}
