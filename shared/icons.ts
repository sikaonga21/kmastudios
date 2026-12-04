/** Icons a category can use. The website maps each key to a drawing. */
export const CATEGORY_ICONS = [
  "camera",
  "gem",
  "flame",
  "heart",
  "rose",
  "cake",
  "gift",
  "party",
  "trees",
  "sun",
  "mountain",
  "leaf",
  "sparkles",
  "brush",
  "palette",
  "briefcase",
  "shirt",
  "glasses",
  "star",
  "mic",
  "drama",
  "graduation",
  "users",
  "home",
  "crown",
  "castle",
  "wand",
  "handheart",
  "baby",
  "church",
  "utensils",
  "car",
  "plane",
  "video",
  "film",
  "paw",
] as const;

export type CategoryIcon = (typeof CATEGORY_ICONS)[number];

export function isCategoryIcon(value: unknown): value is CategoryIcon {
  return typeof value === "string" && (CATEGORY_ICONS as readonly string[]).includes(value);
}

const KEYWORDS: [RegExp, CategoryIcon][] = [
  [/wedding|bride|bridal|marriage|kitchen party|engag/i, "gem"],
  [/chilanga|mulilo|traditional|culture|ceremon/i, "flame"],
  [/love|romantic|couple|valentine|date/i, "heart"],
  [/birthday|cake|smash/i, "cake"],
  [/event|party|launch|conference|concert|festival/i, "party"],
  [/outdoor|nature|park|garden|safari|lifestyle/i, "trees"],
  [/makeup|make-up|beauty|glam|bridal hair|nails/i, "sparkles"],
  [/corporate|business|headshot|office|brand|commercial/i, "briefcase"],
  [/fashion|model|lookbook|editorial|style/i, "shirt"],
  [/celeb|artist|influencer|vip|star/i, "star"],
  [/music|singer|musician|podcast/i, "mic"],
  [/graduat|school|campus/i, "graduation"],
  [/family|friends|group|reunion/i, "users"],
  [/fairy|fantasy|princess|queen|king/i, "castle"],
  [/maternity|pregnan|bump|mother/i, "handheart"],
  [/bab|newborn|infant|kid|child/i, "baby"],
  [/church|baptism|christening|faith/i, "church"],
  [/food|restaurant|menu|chef/i, "utensils"],
  [/car|auto|vehicle/i, "car"],
  [/travel|destination|holiday/i, "plane"],
  [/video|film|cinemat/i, "video"],
  [/pet|dog|cat|animal/i, "paw"],
  [/home|house|real estate|property|interior/i, "home"],
];

/** Picks a sensible icon from a category's name. */
export function guessIcon(name: string): CategoryIcon {
  for (const [pattern, icon] of KEYWORDS) if (pattern.test(name)) return icon;
  return "camera";
}
