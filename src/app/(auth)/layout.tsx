import type { ReactNode } from "react";
import { BrandLogo } from "@/components/brand-logo";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center bg-gradient-to-br from-emerald-50/80 via-slate-50 to-white px-4 py-10">
      <div className="mb-6">
        <BrandLogo href="/" />
      </div>
      <div className="w-full max-w-md">{children}</div>
    </div>
  );
}
