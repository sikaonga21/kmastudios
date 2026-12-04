import crypto from "node:crypto";
import type { Category, Photo, StudioSettings } from "../shared/types.js";
import type { CategoryIcon } from "../shared/icons.js";

interface CategorySeed {
  slug: string;
  name: string;
  description: string;
  icon: CategoryIcon;
  tones: [string, string];
}

export const DEFAULT_CATEGORIES: CategorySeed[] = [
  { slug: "weddings", name: "Weddings", icon: "gem", description: "Your whole day, from getting ready to the last dance.", tones: ["#F3E7D3", "#C9A46A"] },
  { slug: "chilanga-mulilo", name: "Chilanga Mulilo", icon: "flame", description: "The traditional pre-wedding ceremony: family, food, chitenge and culture, captured with respect.", tones: ["#E9B872", "#9C4A1A"] },
  { slug: "love-romantic", name: "Love & Romantic", icon: "heart", description: "Engagements, pre-weddings and couple sessions full of chemistry.", tones: ["#F2C1C8", "#8E2C48"] },
  { slug: "birthday-shoots", name: "Birthday Shoots", icon: "cake", description: "Studio and outdoor birthday sessions: balloons, cakes and confidence.", tones: ["#FFD9C2", "#E26D5A"] },
  { slug: "events", name: "Events", icon: "party", description: "Launches, parties, conferences and concerts, covered in photo and film.", tones: ["#C9C2E8", "#3C2F7A"] },
  { slug: "outdoor", name: "Outdoor", icon: "trees", description: "Natural light portraits in parks, streets and golden-hour fields.", tones: ["#CFE3C4", "#4F7A3A"] },
  { slug: "makeup-beauty", name: "Makeup & Beauty", icon: "sparkles", description: "Close-up beauty work for makeup artists, brands and portfolios.", tones: ["#F6D5DF", "#B9577A"] },
  { slug: "corporate-fashion", name: "Corporate & Fashion", icon: "briefcase", description: "Headshots, team photos, lookbooks and editorial fashion.", tones: ["#D7DDE6", "#2B3A55"] },
  { slug: "celebrities", name: "Celebrities", icon: "star", description: "Artists, influencers and public figures: covers, press and promo.", tones: ["#2A2A2E", "#C9A04A"] },
  { slug: "graduation", name: "Graduation", icon: "graduation", description: "Celebrate the milestone, gown and all.", tones: ["#1B2F63", "#F5B014"] },
  { slug: "family", name: "Family", icon: "users", description: "Generations together, at home, in studio or outdoors.", tones: ["#EADFCB", "#9A7B4F"] },
  { slug: "fairytale", name: "Fairytale", icon: "castle", description: "Styled fantasy shoots with gowns, props and storybook sets.", tones: ["#E4D7F5", "#B07AC9"] },
  { slug: "maternity", name: "Maternity", icon: "handheart", description: "Elegant bump sessions to remember the wait.", tones: ["#F7E3DA", "#C98B7A"] },
  { slug: "babies", name: "Babies", icon: "baby", description: "Newborn and baby portraits, safe, gentle and adorable.", tones: ["#DCEBF7", "#7FA7CC"] },
];

/** Portrait-heavy mix, like a real photo feed. */
const SAMPLE_SIZES: [number, number][] = [
  [600, 900], [600, 750], [600, 800], [600, 600], [600, 1000], [600, 720],
];

export function newId(): string {
  return crypto.randomUUID();
}

export function createSeedCategoriesAndPhotos(): { categories: Category[]; photos: Photo[] } {
  const categories: Category[] = [];
  const photos: Photo[] = [];
  const start = Date.now();

  DEFAULT_CATEGORIES.forEach((seed, index) => {
    const category: Category = {
      id: newId(),
      name: seed.name,
      slug: seed.slug,
      description: seed.description,
      icon: seed.icon,
      coverPhotoId: null,
      visible: true,
      order: index,
      tones: seed.tones,
    };
    categories.push(category);

    for (let n = 1; n <= 4; n++) {
      const [width, height] = SAMPLE_SIZES[(index * 4 + n) % SAMPLE_SIZES.length];
      photos.push({
        id: newId(),
        categoryId: category.id,
        src: `/api/placeholder/${seed.slug}/${n}.svg?w=${width}&h=${height}`,
        title: "",
        width,
        height,
        sample: true,
        // Spread timestamps so the "All" feed mixes categories.
        createdAt: new Date(start - (n * 100 + index) * 1000).toISOString(),
      });
    }
  });

  return { categories, photos };
}

export function createDefaultSettings(): StudioSettings {
  return {
    name: "KMA Studios",
    tagline: "Photography & film that tells your story.",
    location: "Zambia",
    travelNote: "Available for travel",
    services: ["Weddings", "Events", "Portraits", "Commercial", "Corporate"],
    phone: "0963980042",
    whatsapp: "260963980042",
    email: "Kmamediazm1999@gmail.com",
    instagram: "",
    facebook: "",
    tiktok: "",
    logoSrc: null,
    dailyCapacity: 2,
    depositNote:
      "Your date is secured once your booking deposit is received. Pay with any option below, use your booking reference, then send the proof of payment to us on WhatsApp.",
    paymentMethods: [
      { id: newId(), kind: "mobile", provider: "MTN Mobile Money", accountName: "Alex Mulenga", number: "0963980042", note: "", color: "#FFCB05" },
      { id: newId(), kind: "mobile", provider: "Airtel Money", accountName: "Alex Mulenga", number: "0978839736", note: "", color: "#E40000" },
      { id: newId(), kind: "bank", provider: "Zanaco", accountName: "Alex Mulenga", number: "4487216100192", note: "ZMW account", color: "#C8102E" },
      { id: newId(), kind: "bank", provider: "Indo Zambia Bank (IZB)", accountName: "Alex Mulenga", number: "0011010011249", note: "ZMW account", color: "#D7261E" },
    ],
  };
}
