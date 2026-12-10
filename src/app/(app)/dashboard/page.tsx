import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowDownRight,
  ArrowRight,
  Building2,
  PiggyBank,
  Repeat,
  Sparkles,
  Wallet as WalletIcon,
} from "lucide-react";
import { BudgetAlertsBanner } from "@/components/budgets/budget-alerts-banner";
import { MigrationNotice } from "@/components/finance/migration-notice";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { computeMonthlyBudgetSummary } from "@/lib/finance/budget-engine";
import {
  generateBankInsights,
  generateWalletInsights,
} from "@/lib/finance/insights-engine";
import { getFinanceData } from "@/lib/finance/queries";
import {
  computeConsolidatedSummary,
  computeWalletMetrics,
  round2,
} from "@/lib/finance/wallet-engine";
import { formatDateLabel, formatINR, todayISODate } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Dashboard — SmartSpend",
};

async function DashboardGreetingName() {
  await connection();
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

async function DashboardOverview() {
  const result = await getFinanceData();

  if (result.status !== "ok") {
    return (
      <MigrationNotice
        status={result.status}
        message={result.status === "error" ? result.message : undefined}
      />
    );
  }

  const today = todayISODate();
  const { primaryBank } = result;
  const bankLabel = primaryBank?.name ?? "Primary Bank";

  const activeWallets = result.wallets.filter((w) => !w.archived_at);
  const activeMetrics = activeWallets.map((w) =>
    computeWalletMetrics(w, result.walletEntries, result.transactions, today)
  );
  const summary = computeConsolidatedSummary(
    result.wallets,
    result.walletEntries,
    result.transactions,
    today,
    primaryBank
  );

  const periodWalletSpent = round2(
    activeMetrics.reduce((s, m) => s + m.periodNetSpent, 0)
  );
  const periodWalletLimit = round2(
    activeMetrics.reduce((s, m) => s + m.spendingLimit, 0)
  );
  const remainingWalletBudget = round2(periodWalletLimit - periodWalletSpent);

  const walletInsights = generateWalletInsights(
    activeMetrics,
    result.transactions,
    result.categories,
    today
  );
  const bankInsights = generateBankInsights(
    result.transactions,
    result.categories,
    summary,
    primaryBank
  );

  const budgetSummary = result.budgetsTableReady
    ? computeMonthlyBudgetSummary({
        budgets: result.budgets,
        categories: result.categories,
        transactions: result.transactions,
        month: today.slice(0, 7),
        today,
      })
    : null;

  const monthTotalSpend = summary.monthConsolidatedExpenses;
  const walletSharePct =
    monthTotalSpend > 0
      ? Math.round((summary.monthWalletNetExpenses / monthTotalSpend) * 100)
      : 0;
  const bankSharePct = monthTotalSpend > 0 ? 100 - walletSharePct : 0;

  return (
    <div className="space-y-6">
      {!primaryBank ? (
        <Card className="border-emerald-300 bg-gradient-to-r from-emerald-50 to-white">
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
                <Building2 className="h-5 w-5" />
              </span>
              <div>
                <CardTitle className="text-base font-bold text-slate-900">
                  Set up your Primary Bank Account
                </CardTitle>
                <CardDescription className="text-slate-600">
                  Establish your bank account and initial balance first to
                  unlock Virtual Spending Wallets and bank income tracking.
                </CardDescription>
              </div>
            </div>
            <Link
              href="/bank-wallet"
              className={cn(
                buttonVariants({ size: "lg" }),
                "shrink-0 bg-emerald-600 px-4 text-white hover:bg-emerald-700"
              )}
            >
              Open Bank &amp; Wallet
              <ArrowRight className="h-4 w-4" />
            </Link>
          </CardHeader>
        </Card>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-slate-200/80 bg-white">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="truncate text-sm font-medium text-slate-500">
              {bankLabel}
            </CardTitle>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Building2 className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">
              {formatINR(summary.bankBalance)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Total actual funds: {formatINR(summary.totalActualFunds)}
            </p>
          </CardContent>
        </Card>

        <Card className="border-emerald-200 bg-emerald-50/40">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-emerald-800">
              Total Wallet Balance
            </CardTitle>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-700">
              <WalletIcon className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-emerald-900 tabular-nums">
              {formatINR(summary.totalWalletBalance)}
            </p>
            <p className="mt-1 text-xs text-emerald-700">
              Remaining cycle budget: {formatINR(remainingWalletBudget)}
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 bg-white">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">
              This Month&apos;s Expenses
            </CardTitle>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600">
              <ArrowDownRight className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">
              {formatINR(summary.monthConsolidatedExpenses)}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Transfers excluded · Income {formatINR(summary.monthIncome)}
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 bg-white">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-slate-500">
              Savings Rate (Month)
            </CardTitle>
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
              <PiggyBank className="h-4 w-4" />
            </span>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-slate-900 tabular-nums">
              {summary.monthSavingsRate}%
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Consolidated across bank &amp; wallets
            </p>
          </CardContent>
        </Card>
      </div>

      {budgetSummary && budgetSummary.alerts.length > 0 ? (
        <BudgetAlertsBanner alerts={budgetSummary.alerts} showManageLink />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="border-slate-200/80 bg-white lg:col-span-7">
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
            <div>
              <CardTitle className="text-base font-semibold">
                Virtual Spending Wallets
              </CardTitle>
              <CardDescription>
                Current period spend: {formatINR(periodWalletSpent)} of{" "}
                {formatINR(periodWalletLimit)} limit
              </CardDescription>
            </div>
            <Link
              href="/bank-wallet"
              className={cn(
                buttonVariants({ size: "sm", variant: "outline" }),
                "bg-white"
              )}
            >
              Bank &amp; Wallet
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </CardHeader>
          <CardContent>
            {!primaryBank ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center">
                <p className="text-sm font-medium text-slate-700">
                  Wallets unlock after Primary Bank setup
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Add your primary bank account and balance in Bank &amp; Wallet
                  first, then allocate funds into weekly or monthly wallets.
                </p>
              </div>
            ) : activeMetrics.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-200 p-6 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No spending wallets yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Create a weekly &ldquo;Daily Spending&rdquo; wallet in Bank
                  &amp; Wallet to isolate everyday chai, mess, and shopping
                  expenses.
                </p>
                <Link
                  href="/bank-wallet"
                  className={cn(
                    buttonVariants({ size: "sm" }),
                    "mt-3 bg-emerald-600 text-white hover:bg-emerald-700"
                  )}
                >
                  Create a wallet
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {activeMetrics.map((m) => {
                  const barPct = Math.min(100, Math.max(0, m.utilizationPct));
                  const barTone =
                    m.utilizationPct >= 100
                      ? "bg-rose-500"
                      : m.utilizationPct >= 70
                        ? "bg-amber-500"
                        : "bg-emerald-600";
                  return (
                    <Link
                      key={m.wallet.id}
                      href={`/bank-wallet/${m.wallet.id}`}
                      className="block rounded-xl border border-slate-100 p-3 transition hover:border-emerald-200 hover:bg-slate-50/60"
                    >
                      <div className="flex items-center justify-between gap-2 text-sm">
                        <span className="flex items-center gap-2 font-semibold text-slate-900">
                          <span
                            className="h-2.5 w-2.5 rounded-full"
                            style={{ backgroundColor: m.wallet.color }}
                          />
                          {m.wallet.name}
                        </span>
                        <span className="font-semibold text-emerald-700 tabular-nums">
                          {formatINR(m.periodAvailableBalance)} left
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={cn("h-full rounded-full", barTone)}
                          style={{ width: `${barPct}%` }}
                        />
                      </div>
                      <div className="mt-1.5 flex items-center justify-between text-xs text-slate-500">
                        <span>
                          Spent {formatINR(m.periodNetSpent)} /{" "}
                          {formatINR(m.spendingLimit)} ({m.utilizationPct}%)
                        </span>
                        <span>{m.cycle.remainingDays}d left</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="space-y-6 lg:col-span-5">
          <Card className="border-slate-200/80 bg-white">
            <CardHeader className="pb-2">
              <CardTitle className="text-base font-semibold">
                Wallet vs. Bank Spending (This Month)
              </CardTitle>
              <CardDescription>
                Separate analytics without double counting wallet transfers.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-emerald-50/70 p-3">
                  <p className="text-xs font-medium text-emerald-800">
                    Wallet Spends
                  </p>
                  <p className="mt-1 text-lg font-bold text-emerald-900 tabular-nums">
                    {formatINR(summary.monthWalletNetExpenses)}
                  </p>
                  <p className="text-[11px] text-emerald-700">
                    {walletSharePct}% of total
                  </p>
                </div>
                <div className="rounded-xl bg-slate-100/80 p-3">
                  <p className="text-xs font-medium text-slate-600">
                    Bank Spends
                  </p>
                  <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                    {formatINR(summary.monthBankNetExpenses)}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {bankSharePct}% of total
                  </p>
                </div>
              </div>
              <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className="h-full bg-emerald-500"
                  style={{ width: `${walletSharePct}%` }}
                />
                <div
                  className="h-full bg-slate-700"
                  style={{ width: `${bankSharePct}%` }}
                />
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200/80 bg-white">
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
              <div>
                <div className="flex items-center gap-1.5">
                  <Repeat className="h-4 w-4 text-indigo-600" />
                  <CardTitle className="text-base font-semibold">
                    Upcoming Recurring Bank Payments
                  </CardTitle>
                </div>
                <CardDescription>
                  Monthly equivalent: {formatINR(summary.monthlyRecurringBankTotal)}
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {summary.upcomingRecurringBankPayments.length === 0 ? (
                <p className="py-3 text-xs text-slate-500">
                  No recurring bank bills marked yet. Mark Spotify, Netflix, or
                  rent as recurring under {bankLabel}.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {summary.upcomingRecurringBankPayments
                    .slice(0, 4)
                    .map((item) => (
                      <li
                        key={item.transaction.id}
                        className="flex items-center justify-between gap-2 py-2 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-800">
                            {item.transaction.note || "Recurring payment"}
                          </p>
                          <p className="text-xs text-slate-500">
                            Due {formatDateLabel(item.nextDueDate)} ·{" "}
                            {item.transaction.recurrence ?? "monthly"}
                          </p>
                        </div>
                        <span className="shrink-0 font-semibold text-slate-900 tabular-nums">
                          {formatINR(item.transaction.amount)}
                        </span>
                      </li>
                    ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="border-emerald-200/80 bg-gradient-to-br from-emerald-50/50 to-white">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-emerald-600" />
                <CardTitle className="text-sm font-semibold text-slate-900">
                  Wallet Spending Highlights
                </CardTitle>
              </div>
              <Link
                href="/insights"
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                Explore AI →
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {walletInsights.slice(0, 2).map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-slate-200/70 bg-white px-3 py-2 text-xs"
              >
                <p className="font-semibold text-slate-900">{item.title}</p>
                <p className="mt-0.5 text-slate-600">{item.message}</p>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 bg-white">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="h-4 w-4 text-slate-600" />
                <CardTitle className="text-sm font-semibold text-slate-900">
                  Bank &amp; Recurring Highlights
                </CardTitle>
              </div>
              <Link
                href="/insights"
                className="text-xs font-semibold text-slate-700 hover:underline"
              >
                Explore AI →
              </Link>
            </div>
          </CardHeader>
          <CardContent className="space-y-2">
            {bankInsights.slice(0, 2).map((item) => (
              <div
                key={item.id}
                className="rounded-lg border border-slate-100 bg-slate-50/60 px-3 py-2 text-xs"
              >
                <p className="font-semibold text-slate-900">{item.title}</p>
                <p className="mt-0.5 text-slate-600">{item.message}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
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
            Primary Bank, Virtual Spending Wallets, and recurring bills at a
            glance.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Badge
            variant="secondary"
            className="w-fit border border-emerald-200 bg-emerald-50 text-emerald-700"
          >
            Bank &amp; Wallet Active
          </Badge>
          <Link
            href="/bank-wallet"
            className={cn(
              buttonVariants({ size: "sm" }),
              "bg-emerald-600 text-white hover:bg-emerald-700"
            )}
          >
            Bank &amp; Wallet
          </Link>
        </div>
      </div>

      <Suspense
        fallback={
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-28 animate-pulse rounded-xl bg-slate-200/70"
                />
              ))}
            </div>
            <div className="h-64 animate-pulse rounded-xl bg-slate-200/60" />
          </div>
        }
      >
        <DashboardOverview />
      </Suspense>
    </div>
  );
}
