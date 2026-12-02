import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  PiggyBank,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Dashboard — SmartSpend",
};

async function DashboardGreetingName() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const displayName =
    (typeof user?.user_metadata?.full_name === "string" &&
      user.user_metadata.full_name.trim()) ||
    user?.email?.split("@")[0] ||
    "there";

  return <>Welcome back, {displayName}</>;
}

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            <Suspense fallback={<>Welcome back</>}>
              <DashboardGreetingName />
            </Suspense>
          </h1>
          <p className="text-sm text-slate-500">
            Here is your personal finance overview for this month.
          </p>
        </div>
        <Badge
          variant="secondary"
          className="w-fit border border-emerald-200 bg-emerald-50 text-emerald-700"
        >
          Phase 1 Active • Auth Ready
        </Badge>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="border-slate-200/80 bg-white">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">
              Total Income
            </CardTitle>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
              <ArrowUpRight className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-slate-900">₹0</p>
            <p className="mt-1 text-xs text-slate-500">
              Allowance, stipends &amp; freelance income
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 bg-white">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">
              Total Expenses
            </CardTitle>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
              <ArrowDownRight className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-slate-900">₹0</p>
            <p className="mt-1 text-xs text-slate-500">
              UPI, mess bills, travel &amp; daily spends
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 bg-white">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">
              Savings Rate
            </CardTitle>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
              <PiggyBank className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-slate-900">0%</p>
            <p className="mt-1 text-xs text-slate-500">
              Calculated automatically from your logs
            </p>
          </CardContent>
        </Card>
      </div>

      <Card className="border-emerald-200 bg-gradient-to-br from-emerald-50/70 to-white">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-emerald-600" />
            <CardTitle className="text-lg font-semibold text-slate-900">
              Next up: Phase 2 — Database &amp; Transactions
            </CardTitle>
          </div>
          <CardDescription className="text-slate-600">
            Your authentication and protected workspace shell are live. In Phase
            2, we&apos;ll create your PostgreSQL tables in Supabase, seed Indian
            student categories (Mess, Canteen, UPI, Travel), and build instant
            transaction logging.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link
            href="/transactions"
            className={cn(
              buttonVariants({ size: "lg" }),
              "bg-emerald-600 text-white hover:bg-emerald-700"
            )}
          >
            Preview Transactions Page
            <ArrowRight className="h-4 w-4" />
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}
