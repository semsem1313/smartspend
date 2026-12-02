import Link from "next/link";
import { Wallet } from "lucide-react";

interface BrandLogoProps {
  href?: string;
  size?: "sm" | "md";
}

export function BrandLogo({ href = "/", size = "md" }: BrandLogoProps) {
  const iconBox =
    size === "sm" ? "h-8 w-8 rounded-lg" : "h-9 w-9 rounded-xl";
  const iconSize = size === "sm" ? "h-4 w-4" : "h-5 w-5";
  const textSize = size === "sm" ? "text-lg" : "text-xl";

  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 font-bold tracking-tight text-slate-900"
    >
      <span
        className={`inline-flex ${iconBox} items-center justify-center bg-emerald-600 text-white shadow-sm`}
      >
        <Wallet className={iconSize} />
      </span>
      <span className={textSize}>
        Smart<span className="text-emerald-600">Spend</span>
      </span>
    </Link>
  );
}
