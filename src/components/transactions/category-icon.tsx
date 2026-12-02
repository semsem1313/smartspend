import {
  BookOpen,
  Briefcase,
  Bus,
  CirclePlus,
  Coffee,
  Dumbbell,
  Film,
  Gift,
  GraduationCap,
  HeartPulse,
  House,
  Laptop,
  Plane,
  ShoppingBag,
  Smartphone,
  Tag,
  Tv,
  Users,
  Utensils,
  Wallet,
} from "lucide-react";

interface CategoryIconProps {
  name: string | null | undefined;
  className?: string;
}

export function CategoryIcon({ name, className }: CategoryIconProps) {
  switch (name) {
    case "utensils":
      return <Utensils className={className} />;
    case "coffee":
      return <Coffee className={className} />;
    case "bus":
      return <Bus className={className} />;
    case "house":
      return <House className={className} />;
    case "book-open":
      return <BookOpen className={className} />;
    case "users":
      return <Users className={className} />;
    case "film":
      return <Film className={className} />;
    case "shopping-bag":
      return <ShoppingBag className={className} />;
    case "tv":
      return <Tv className={className} />;
    case "smartphone":
      return <Smartphone className={className} />;
    case "heart-pulse":
      return <HeartPulse className={className} />;
    case "wallet":
      return <Wallet className={className} />;
    case "briefcase":
      return <Briefcase className={className} />;
    case "laptop":
      return <Laptop className={className} />;
    case "graduation-cap":
      return <GraduationCap className={className} />;
    case "circle-plus":
      return <CirclePlus className={className} />;
    case "gift":
      return <Gift className={className} />;
    case "plane":
      return <Plane className={className} />;
    case "dumbbell":
      return <Dumbbell className={className} />;
    case "tag":
    default:
      return <Tag className={className} />;
  }
}
