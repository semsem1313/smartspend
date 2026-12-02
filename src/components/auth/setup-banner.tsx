import { AlertTriangle } from "lucide-react";

interface SetupBannerProps {
  configured: boolean;
}

export function SetupBanner({ configured }: SetupBannerProps) {
  if (configured) {
    return null;
  }

  return (
    <div
      role="status"
      className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-xs text-amber-900"
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <div className="space-y-1">
          <p className="font-semibold">Supabase setup required</p>
          <p className="leading-relaxed text-amber-800">
            Add your <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">.env.local</code>, then restart{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 font-mono">npm run dev</code> to enable login and signup.
          </p>
        </div>
      </div>
    </div>
  );
}
