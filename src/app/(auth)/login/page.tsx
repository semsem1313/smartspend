import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/login-form";
import { SetupBanner } from "@/components/auth/setup-banner";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = {
  title: "Log in — SmartSpend",
};

async function LoginCardContent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const configured = isSupabaseConfigured();
  const errorParam = typeof params.error === "string" ? params.error : undefined;

  const initialError =
    errorParam === "auth_callback_failed"
      ? "Google sign-in could not be completed. Please try again."
      : undefined;

  return (
    <>
      <SetupBanner configured={configured} />
      <LoginForm configured={configured} initialError={initialError} />
    </>
  );
}

export default function LoginPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return (
    <Card className="border-slate-200/80 bg-white shadow-lg shadow-slate-200/50">
      <CardHeader className="space-y-1 pb-2 text-center">
        <CardTitle className="text-2xl font-bold tracking-tight text-slate-900">
          Welcome back
        </CardTitle>
        <CardDescription className="text-slate-500">
          Log in to track your campus expenses and monthly budgets.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-2">
        <Suspense
          fallback={
            <div className="space-y-4 py-2">
              <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
              <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
              <div className="h-10 animate-pulse rounded-lg bg-slate-100" />
            </div>
          }
        >
          <LoginCardContent searchParams={searchParams} />
        </Suspense>
      </CardContent>
    </Card>
  );
}
