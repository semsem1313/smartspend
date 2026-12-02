import { CategoryIcon } from "@/components/transactions/category-icon";
import { cn } from "@/lib/utils";

interface CategoryIconBadgeProps {
  icon: string | null | undefined;
  color: string | null | undefined;
  size?: "sm" | "md";
  className?: string;
}

export function CategoryIconBadge({
  icon,
  color,
  size = "md",
  className,
}: CategoryIconBadgeProps) {
  const tint = color ?? "#94a3b8";

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-xl",
        size === "sm" ? "h-7 w-7" : "h-10 w-10",
        className
      )}
      style={{ backgroundColor: `${tint}1f`, color: tint }}
    >
      <CategoryIcon
        name={icon}
        className={size === "sm" ? "h-3.5 w-3.5" : "h-5 w-5"}
      />
    </span>
  );
}
