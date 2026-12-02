import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  IndianRupee,
  PiggyBank,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

const FEATURES = [
  {
    title: "Built for Indian Campus Life",
    description:
      "Pre-configured for ₹ currency, UPI/Cash/Card tags, mess bills, hostel fees, and campus canteen runs.",
    icon: IndianRupee,
  },
  {
    title: "Monthly Category Budgets",
    description:
      "Set limits for Food, Travel, Academics, and Entertainment with visual progress bars and 80% alerts.",
    icon: PiggyBank,
  },
  {
    title: "Visual Spending Reports",
    description:
      "Spot trends with interactive Bar, Pie, and Line charts filtered across any custom date range.",
    icon: BarChart3,
  },
  {
    title: "AI Financial Insights",
    description:
      "Auto-categorize messy UPI notes and ask questions like 'How much did I spend on food last month?'",
    icon: Sparkles,
  },
];

async function checkIsLoggedIn(): Promise<boolean> {
  await connection();
  if (!isSupabaseConfigured()) {
    return false;
  }

  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return Boolean(user);
  } catch {
    return false;
  }
}

async function HeaderAuthActions() {
  const isLoggedIn = await checkIsLoggedIn();

  if (isLoggedIn) {
    return (
      <Link
        href="/dashboard"
        className={cn(
          buttonVariants({ size: "lg" }),
          "bg-emerald-600 px-4 text-white hover:bg-emerald-700"
        )}
      >
        Go to Dashboard
        <ArrowRight className="h-4 w-4" />
      </Link>
    );
  }

  return (
    <>
      <Link
        href="/login"
        className={cn(
          buttonVariants({ variant: "ghost", size: "lg" }),
          "px-3.5 text-slate-700 hover:bg-slate-100"
        )}
      >
        Log in
      </Link>
      <Link
        href="/signup"
        className={cn(
          buttonVariants({ size: "lg" }),
          "bg-emerald-600 px-4 text-white hover:bg-emerald-700"
        )}
      >
        Get Started Free
      </Link>
    </>
  );
}

async function HeroAuthCtas() {
  const isLoggedIn = await checkIsLoggedIn();

  return (
    <div className="flex flex-wrap items-center gap-3 pt-1">
      <Link
        href={isLoggedIn ? "/dashboard" : "/signup"}
        className={cn(
          buttonVariants({ size: "lg" }),
          "h-11 bg-emerald-600 px-6 text-base font-semibold text-white shadow-sm hover:bg-emerald-700"
        )}
      >
        {isLoggedIn ? "Open Dashboard" : "Start Tracking Free"}
        <ArrowRight className="h-4 w-4" />
      </Link>
      {!isLoggedIn ? (
        <Link
          href="/login"
          className={cn(
            buttonVariants({ variant: "outline", size: "lg" }),
            "h-11 border-slate-300 bg-white px-6 text-base font-medium text-slate-700 hover:bg-slate-50"
          )}
        >
          I already have an account
        </Link>
      ) : null}
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-b from-emerald-50/60 via-white to-slate-50">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <BrandLogo href="/" />
          <nav className="flex items-center gap-2.5">
            <Suspense
              fallback={
                <Link
                  href="/signup"
                  className={cn(
                    buttonVariants({ size: "lg" }),
                    "bg-emerald-600 px-4 text-white hover:bg-emerald-700"
                  )}
                >
                  Get Started Free
                </Link>
              }
            >
              <HeaderAuthActions />
            </Suspense>
          </nav>
        </div>
      </header>

      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8 lg:py-20">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            <div className="space-y-6 lg:col-span-6">
              <Badge
                variant="secondary"
                className="h-auto border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700"
              >
                <Sparkles className="mr-1 h-3.5 w-3.5" />
                Built for Indian College Students
              </Badge>

              <h1 className="text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl lg:text-5xl lg:leading-[1.12]">
                Track every <span className="text-emerald-600">₹</span> — from
                campus chai &amp; UPI spends to monthly budgets
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
                SmartSpend helps you log pocket money, internship stipends, mess
                bills, and daily UPI payments in seconds — with clear charts and
                AI insights that keep you in control all semester.
              </p>

              <Suspense
                fallback={
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <Link
                      href="/signup"
                      className={cn(
                        buttonVariants({ size: "lg" }),
                        "h-11 bg-emerald-600 px-6 text-base font-semibold text-white shadow-sm hover:bg-emerald-700"
                      )}
                    >
                      Start Tracking Free
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                    <Link
                      href="/login"
                      className={cn(
                        buttonVariants({ variant: "outline", size: "lg" }),
                        "h-11 border-slate-300 bg-white px-6 text-base font-medium text-slate-700 hover:bg-slate-50"
                      )}
                    >
                      I already have an account
                    </Link>
                  </div>
                }
              >
                <HeroAuthCtas />
              </Suspense>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-sm text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                  100% free for students
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  Private row-level security
                </span>
              </div>
            </div>

            <div className="lg:col-span-6">
              <Card className="border-slate-200/90 bg-white p-1 shadow-xl shadow-emerald-950/5">
                <CardHeader className="border-b border-slate-100 pb-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
                        <Wallet className="h-4 w-4" />
                      </span>
                      <div>
                        <CardTitle className="text-sm font-semibold text-slate-900">
                          Campus Snapshot (Sample)
                        </CardTitle>
                        <p className="text-xs text-slate-500">
                          December 2026 • Hostel &amp; UPI
                        </p>
                      </div>
                    </div>
                    <Badge className="bg-emerald-600 text-white">
                      38% Saved
                    </Badge>
                  </div>
                </CardHeader>

                <CardContent className="space-y-5 pt-4">
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-[11px] font-medium text-slate-500">
                        Allowance
                      </p>
                      <p className="mt-1 text-base font-bold text-slate-900 sm:text-lg">
                        ₹12,000
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-3">
                      <p className="text-[11px] font-medium text-slate-500">
                        Spent
                      </p>
                      <p className="mt-1 text-base font-bold text-rose-600 sm:text-lg">
                        ₹7,450
                      </p>
                    </div>
                    <div className="rounded-xl bg-emerald-50 p-3">
                      <p className="text-[11px] font-medium text-emerald-700">
                        Remaining
                      </p>
                      <p className="mt-1 text-base font-bold text-emerald-700 sm:text-lg">
                        ₹4,550
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/70 p-3.5">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-slate-800">
                        Food &amp; Mess Budget
                      </span>
                      <span className="text-amber-700">
                        ₹3,200 / ₹4,000 (80%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-amber-100">
                      <div className="h-full w-4/5 rounded-full bg-amber-500" />
                    </div>
                  </div>

                  <div className="space-y-2.5 text-sm">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Recent Activity
                    </p>
                    <div className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2">
                      <div>
                        <p className="font-medium text-slate-800">
                          Canteen Chai &amp; Samosa
                        </p>
                        <p className="text-xs text-slate-500">
                          Food • UPI • Today
                        </p>
                      </div>
                      <span className="font-semibold text-rose-600">-₹45</span>
                    </div>
                    <div className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2">
                      <div>
                        <p className="font-medium text-slate-800">
                          Hostel Mess Monthly Bill
                        </p>
                        <p className="text-xs text-slate-500">
                          Mess • UPI • 1 Dec
                        </p>
                      </div>
                      <span className="font-semibold text-rose-600">
                        -₹2,800
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
        </section>

        <section className="border-t border-slate-200/80 bg-white py-14 sm:py-16">
          <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
            <div className="mb-10 max-w-2xl">
              <h2 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Everything you need, zero financial clutter
              </h2>
              <p className="mt-2 text-slate-600">
                Designed to work smoothly across desktop and mobile browsers so
                logging an expense takes under five seconds.
              </p>
            </div>

            <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
              {FEATURES.map((feature) => {
                const Icon = feature.icon;
                return (
                  <Card
                    key={feature.title}
                    className="border-slate-200/80 bg-slate-50/50 transition-shadow hover:shadow-md"
                  >
                    <CardHeader className="pb-2">
                      <span className="mb-2 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
                        <Icon className="h-5 w-5" />
                      </span>
                      <CardTitle className="text-base font-semibold text-slate-900">
                        {feature.title}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <p className="text-sm leading-relaxed text-slate-600">
                        {feature.description}
                      </p>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-slate-50 py-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <p>SmartSpend — Personal Finance Tracker for Students</p>
          <p>Built with Next.js, Supabase &amp; Gemini</p>
        </div>
      </footer>
    </div>
  );
}
