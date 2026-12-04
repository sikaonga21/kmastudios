import {
  Baby,
  Brush,
  Briefcase,
  Cake,
  Camera,
  Car,
  Castle,
  Church,
  Clapperboard,
  Crown,
  Drama,
  Flame,
  Gem,
  Gift,
  Glasses,
  GraduationCap,
  HandHeart,
  Heart,
  House,
  Leaf,
  Mic,
  Mountain,
  Palette,
  PartyPopper,
  PawPrint,
  Plane,
  Rose,
  Shirt,
  Sparkles,
  Star,
  Sun,
  Trees,
  Users,
  Utensils,
  Video,
  WandSparkles,
  type LucideIcon,
} from "lucide-react";
import type { Category } from "../../shared/types";
import type { CategoryIcon } from "../../shared/icons";
import { swatchColors } from "../lib/colors";

export const ICON_COMPONENTS: Record<CategoryIcon, LucideIcon> = {
  camera: Camera,
  gem: Gem,
  flame: Flame,
  heart: Heart,
  rose: Rose,
  cake: Cake,
  gift: Gift,
  party: PartyPopper,
  trees: Trees,
  sun: Sun,
  mountain: Mountain,
  leaf: Leaf,
  sparkles: Sparkles,
  brush: Brush,
  palette: Palette,
  briefcase: Briefcase,
  shirt: Shirt,
  glasses: Glasses,
  star: Star,
  mic: Mic,
  drama: Drama,
  graduation: GraduationCap,
  users: Users,
  home: House,
  crown: Crown,
  castle: Castle,
  wand: WandSparkles,
  handheart: HandHeart,
  baby: Baby,
  church: Church,
  utensils: Utensils,
  car: Car,
  plane: Plane,
  video: Video,
  film: Clapperboard,
  paw: PawPrint,
};

export function CategoryIconGlyph({ icon, size = 16 }: { icon: string; size?: number }) {
  const Icon = ICON_COMPONENTS[icon as CategoryIcon] ?? Camera;
  return <Icon size={size} strokeWidth={2} aria-hidden="true" />;
}

/** Round badge with the category's icon, in the category's colours. */
export function CategorySwatch({ category, size = 32 }: { category: Pick<Category, "icon" | "tones">; size?: number }) {
  const colors = swatchColors(category.tones);
  return (
    <span className="type-swatch" style={{ width: size, height: size, ...colors }} aria-hidden="true">
      <CategoryIconGlyph icon={category.icon} size={Math.round(size * 0.54)} />
    </span>
  );
}
