"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowDownRight,
  ArrowUpRight,
  Building2,
  CalendarRange,
  Filter,
  PiggyBank,
  Repeat,
  RotateCcw,
  TrendingDown,
  TrendingUp,
  Wallet as WalletIcon,
} from "lucide-react";
import { CategoryIcon } from "@/components/transactions/category-icon";
import { CategoryIconBadge } from "@/components/transactions/category-icon-badge";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  computeFinancialReport,
  type CategorySlice,
  type DateRangePreset,
  type PaymentMethodSlice,
  type ReportSourceFilter,
} from "@/lib/finance/reports-engine";
import type {
  BankAccount,
  Category,
  PaymentMethod,
  Transaction,
  Wallet,
  WalletEntry,
} from "@/lib/finance/types";
import { formatDateLabel, formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

interface ReportsDashboardProps {
  primaryBank: BankAccount | null;
  categories: Category[];
  transactions: Transaction[];
  wallets: Wallet[];
  walletEntries: WalletEntry[];
  initialToday: string;
}

const PRESET_OPTIONS: Array<{ value: DateRangePreset; label: string }> = [
  { value: "this_month", label: "This Month" },
  { value: "last_30d", label: "30 Days" },
  { value: "last_3m", label: "3 Months" },
  { value: "last_6m", label: "6 Months" },
  { value: "this_year", label: "This Year" },
  { value: "all_time", label: "All Time" },
  { value: "custom", label: "Custom" },
];

const PAYMENT_METHOD_COLORS: Record<PaymentMethod, string> = {
  UPI: "#10b981",
  Card: "#6366f1",
  Cash: "#f59e0b",
  Bank: "#0ea5e9",
};

const subscribeNoop = () => () => {};

function formatCompactINR(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 100_000) {
    return `${sign}₹${(abs / 100_000).toFixed(1).replace(/\.0$/, "")}L`;
  }
  if (abs >= 1_000) {
    return `${sign}₹${(abs / 1_000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return `${sign}₹${Math.round(abs)}`;
}

interface RechartsPayloadItem {
  name?: string;
  value?: number | string | Array<number | string>;
  color?: string;
  payload?: unknown;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: RechartsPayloadItem[];
  label?: string | number;
}

function CashflowTooltip({
  active,
  payload,
  label,
  inflowLabel,
}: CustomTooltipProps & { inflowLabel: string }) {
  if (!active || !payload || payload.length === 0) return null;

  const incomeItem = payload[0];
  const expenseItem = payload[1];
  const income = Number(incomeItem?.value ?? 0);
  const expenses = Number(expenseItem?.value ?? 0);
  const net = income - expenses;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="mb-1.5 font-semibold text-slate-800">{String(label ?? "")}</p>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            {inflowLabel}
          </span>
          <span className="font-semibold text-slate-900">{formatINR(income)}</span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-slate-600">
            <span className="h-2 w-2 rounded-full bg-rose-500" />
            Spending
          </span>
          <span className="font-semibold text-slate-900">
            {formatINR(expenses)}
          </span>
        </div>
        <div className="mt-1 flex items-center justify-between gap-4 border-t border-slate-100 pt-1">
          <span className="text-slate-500">Net</span>
          <span
            className={cn(
              "font-semibold",
              net >= 0 ? "text-emerald-600" : "text-rose-600"
            )}
          >
            {net >= 0 ? `+${formatINR(net)}` : formatINR(net)}
          </span>
        </div>
      </div>
    </div>
  );
}

function TrendTooltip({
  active,
  payload,
  label,
  mode,
}: CustomTooltipProps & { mode: "source" | "cumulative" }) {
  if (!active || !payload || payload.length === 0) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="mb-1.5 font-semibold text-slate-800">{String(label ?? "")}</p>
      <div className="space-y-1">
        {payload.map((entry, idx) => (
          <div
            key={`${entry.name ?? idx}`}
            className="flex items-center justify-between gap-4"
          >
            <span className="flex items-center gap-1.5 text-slate-600">
              <span
                className="h-2 w-2 rounded-full"
                style={{ backgroundColor: entry.color ?? "#10b981" }}
              />
              {mode === "cumulative" ? "Cumulative Spend" : entry.name}
            </span>
            <span className="font-semibold text-slate-900">
              {formatINR(Number(entry.value ?? 0))}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function CategoryTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const slice = payload[0]?.payload as CategorySlice | undefined;
  if (!slice) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <div className="flex items-center gap-1.5 font-semibold text-slate-800">
        <span
          className="h-2.5 w-2.5 rounded-full"
          style={{ backgroundColor: slice.color }}
        />
        {slice.name}
      </div>
      <div className="mt-1 space-y-0.5 text-slate-600">
        <p>
          Spent:{" "}
          <span className="font-semibold text-slate-900">
            {formatINR(slice.amount)}
          </span>{" "}
          ({slice.percentage}%)
        </p>
        <p>
          {slice.count} {slice.count === 1 ? "expense" : "expenses"}
        </p>
      </div>
    </div>
  );
}

function PaymentMethodTooltip({ active, payload }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const item = payload[0]?.payload as PaymentMethodSlice | undefined;
  if (!item) return null;

  return (
    <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md">
      <p className="font-semibold text-slate-800">{item.method}</p>
      <p className="mt-0.5 text-slate-600">
        <span className="font-semibold text-slate-900">
          {formatINR(item.amount)}
        </span>{" "}
        ({item.percentage}%) · {item.count}{" "}
        {item.count === 1 ? "txn" : "txns"}
      </p>
    </div>
  );
}

function ChartSkeleton({ heightClass = "h-64" }: { heightClass?: string }) {
  return (
    <div
      className={cn(
        "w-full animate-pulse rounded-lg bg-slate-100/80",
        heightClass
      )}
    />
  );
}

export function ReportsDashboard({
  primaryBank,
  categories,
  transactions,
  wallets,
  walletEntries,
  initialToday,
}: ReportsDashboardProps) {
  const isClient = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false
  );

  const [preset, setPreset] = useState<DateRangePreset>("this_month");
  const [sourceFilter, setSourceFilter] = useState<ReportSourceFilter>("all");
  const [customStart, setCustomStart] = useState(
    `${initialToday.slice(0, 7)}-01`
  );
  const [customEnd, setCustomEnd] = useState(initialToday);
  const [trendMode, setTrendMode] = useState<"source" | "cumulative">("source");

  const bankLabel = primaryBank?.name ?? "Primary Bank";
  const isWalletScoped =
    sourceFilter === "wallet" || sourceFilter.startsWith("wallet:");

  const report = useMemo(
    () =>
      computeFinancialReport({
        transactions,
        categories,
        wallets,
        walletEntries,
        primaryBank,
        today: initialToday,
        preset,
        sourceFilter,
        customStart,
        customEnd,
      }),
    [
      transactions,
      categories,
      wallets,
      walletEntries,
      primaryBank,
      initialToday,
      preset,
      sourceFilter,
      customStart,
      customEnd,
    ]
  );

  const hasAnyTransactions = transactions.length > 0;
  const hasFilteredActivity =
    report.kpis.transactionCount > 0 || report.kpis.walletAllocatedIn > 0;

  const inflowLabel = isWalletScoped ? "Wallet Allocations" : "Total Income";
  const inflowSeriesName = isWalletScoped ? "Allocated" : "Income";
  const savingsLabel = isWalletScoped ? "Net Wallet Flow" : "Net Savings";
  const inflowValue = isWalletScoped
    ? report.kpis.walletAllocatedIn
    : report.kpis.totalIncome;

  const activeWallets = wallets.filter((w) => !w.archived_at);
  const archivedWallets = wallets.filter((w) => Boolean(w.archived_at));

  const walletSharePct =
    report.kpis.netExpenses > 0
      ? Math.round(
          (report.kpis.walletNetExpenses / report.kpis.netExpenses) * 100
        )
      : 0;
  const bankSharePct =
    report.kpis.netExpenses > 0 ? Math.max(0, 100 - walletSharePct) : 0;

  const recurringSharePct =
    report.kpis.netExpenses > 0
      ? Math.round(
          (report.kpis.recurringBankExpenses / report.kpis.netExpenses) * 100
        )
      : 0;

  const resetFilters = () => {
    setPreset("this_month");
    setSourceFilter("all");
    setCustomStart(`${initialToday.slice(0, 7)}-01`);
    setCustomEnd(initialToday);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              Reports &amp; Analytics
            </h1>
            <Badge
              variant="outline"
              className="gap-1.5 border-emerald-200 bg-emerald-50 text-emerald-700"
            >
              <CalendarRange className="h-3.5 w-3.5" />
              {report.range.label}
            </Badge>
          </div>
          <p className="mt-0.5 text-sm text-slate-500">
            Visual cashflow, category splits, and source-aware spending trends
            ({report.range.dayCount}{" "}
            {report.range.dayCount === 1 ? "day" : "days"}).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/transactions"
            className={buttonVariants({ variant: "outline", size: "sm" })}
          >
            Transactions
          </Link>
          <Link
            href="/bank-wallet"
            className={buttonVariants({ variant: "default", size: "sm" })}
          >
            Bank &amp; Wallet
          </Link>
        </div>
      </div>

      {/* Filters Bar */}
      <Card className="border-slate-200 bg-white">
        <CardContent className="flex flex-col gap-4 pt-5">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                <CalendarRange className="h-3.5 w-3.5" />
                Range:
              </span>
              {PRESET_OPTIONS.map((option) => {
                const active = preset === option.value;
                return (
                  <Button
                    key={option.value}
                    type="button"
                    size="sm"
                    variant={active ? "default" : "outline"}
                    className={cn(
                      "h-8 text-xs",
                      active
                        ? "bg-emerald-600 text-white hover:bg-emerald-700"
                        : "text-slate-600"
                    )}
                    onClick={() => setPreset(option.value)}
                  >
                    {option.label}
                  </Button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label
                htmlFor="report-source-filter"
                className="inline-flex items-center gap-1 text-xs font-medium text-slate-500"
              >
                <Filter className="h-3.5 w-3.5" />
                Source:
              </label>
              <select
                id="report-source-filter"
                value={sourceFilter}
                onChange={(e) =>
                  setSourceFilter(e.target.value as ReportSourceFilter)
                }
                className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-800 outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              >
                <option value="all">All Sources ({bankLabel} + Wallets)</option>
                <option value="bank">{bankLabel} (Bank Only)</option>
                <option value="wallet">All Spending Wallets</option>
                {activeWallets.map((w) => (
                  <option key={w.id} value={`wallet:${w.id}`}>
                    Wallet: {w.name}
                  </option>
                ))}
                {archivedWallets.map((w) => (
                  <option key={w.id} value={`wallet:${w.id}`}>
                    Wallet: {w.name} (Archived)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {preset === "custom" ? (
            <div className="flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3">
              <div className="flex items-center gap-2">
                <label
                  htmlFor="report-custom-start"
                  className="text-xs font-medium text-slate-500"
                >
                  From
                </label>
                <Input
                  id="report-custom-start"
                  type="date"
                  value={customStart}
                  onChange={(e) => setCustomStart(e.target.value)}
                  className="h-8 w-auto text-xs"
                />
              </div>
              <div className="flex items-center gap-2">
                <label
                  htmlFor="report-custom-end"
                  className="text-xs font-medium text-slate-500"
                >
                  To
                </label>
                <Input
                  id="report-custom-end"
                  type="date"
                  value={customEnd}
                  onChange={(e) => setCustomEnd(e.target.value)}
                  className="h-8 w-auto text-xs"
                />
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {!hasAnyTransactions ? (
        <Card className="border-dashed border-slate-300 bg-white">
          <CardHeader className="items-center text-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <PiggyBank className="h-6 w-6" />
            </div>
            <CardTitle>No transactions recorded yet</CardTitle>
            <CardDescription className="max-w-md">
              Set up your Primary Bank and add income in Bank &amp; Wallet, or
              log your first expense in Transactions to unlock visual charts.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap justify-center gap-2.5 pb-6">
            <Link
              href="/bank-wallet"
              className={buttonVariants({ variant: "default", size: "sm" })}
            >
              Open Bank &amp; Wallet
            </Link>
            <Link
              href="/transactions"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Add Transaction
            </Link>
          </CardContent>
        </Card>
      ) : (
        <>
          {!hasFilteredActivity ? (
            <Card className="border-dashed border-amber-200 bg-amber-50/40">
              <CardContent className="flex flex-col items-start justify-between gap-3 py-4 sm:flex-row sm:items-center">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    No activity matches the selected date range and source
                  </p>
                  <p className="text-xs text-slate-600">
                    Try expanding the date range to 3 Months or All Time, or
                    switching back to All Sources.
                  </p>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={resetFilters}
                  className="gap-1.5"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Filters
                </Button>
              </CardContent>
            </Card>
          ) : null}

          {/* KPI Strip */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card className="border-slate-200 bg-white">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between text-xs font-medium uppercase tracking-wide text-slate-500">
                  <span>{inflowLabel}</span>
                  <ArrowUpRight className="h-4 w-4 text-emerald-600" />
                </CardDescription>
                <CardTitle className="text-2xl font-bold text-slate-900">
                  {formatINR(inflowValue)}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 text-xs text-slate-500">
                {isWalletScoped
                  ? "Net funds allocated from Primary Bank"
                  : "Excludes initial bank balance & wallet transfers"}
              </CardContent>
            </Card>

            <Card className="border-slate-200 bg-white">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between text-xs font-medium uppercase tracking-wide text-slate-500">
                  <span>Net Spending</span>
                  <ArrowDownRight className="h-4 w-4 text-rose-500" />
                </CardDescription>
                <CardTitle className="text-2xl font-bold text-slate-900">
                  {formatINR(report.kpis.netExpenses)}
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center gap-2 pt-0 text-xs">
                {report.kpis.spendDeltaPct !== null ? (
                  <Badge
                    variant="outline"
                    className={cn(
                      "gap-1 text-[11px]",
                      report.kpis.spendDeltaPct <= 0
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-rose-200 bg-rose-50 text-rose-700"
                    )}
                  >
                    {report.kpis.spendDeltaPct <= 0 ? (
                      <TrendingDown className="h-3 w-3" />
                    ) : (
                      <TrendingUp className="h-3 w-3" />
                    )}
                    {report.kpis.spendDeltaPct > 0 ? "+" : ""}
                    {report.kpis.spendDeltaPct}% vs prior
                  </Badge>
                ) : (
                  <span className="text-slate-500">No prior window spend</span>
                )}
                {report.kpis.totalRefunds > 0 ? (
                  <span className="text-emerald-600">
                    ({formatINR(report.kpis.totalRefunds)} refunded)
                  </span>
                ) : null}
              </CardContent>
            </Card>

            <Card className="border-slate-200 bg-white">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between text-xs font-medium uppercase tracking-wide text-slate-500">
                  <span>{savingsLabel}</span>
                  <PiggyBank className="h-4 w-4 text-emerald-600" />
                </CardDescription>
                <CardTitle
                  className={cn(
                    "text-2xl font-bold",
                    report.kpis.netSavings >= 0
                      ? "text-emerald-600"
                      : "text-rose-600"
                  )}
                >
                  {report.kpis.netSavings >= 0
                    ? `+${formatINR(report.kpis.netSavings)}`
                    : formatINR(report.kpis.netSavings)}
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 text-xs text-slate-500">
                {report.kpis.savingsRatePct !== null ? (
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[11px]",
                      report.kpis.savingsRatePct >= 0
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-rose-200 bg-rose-50 text-rose-700"
                    )}
                  >
                    {report.kpis.savingsRatePct}%{" "}
                    {isWalletScoped ? "retained" : "savings rate"}
                  </Badge>
                ) : (
                  <span>
                    {isWalletScoped
                      ? "No allocations in selected range"
                      : "No income recorded in selected range"}
                  </span>
                )}
              </CardContent>
            </Card>

            <Card className="border-slate-200 bg-white">
              <CardHeader className="pb-2">
                <CardDescription className="flex items-center justify-between text-xs font-medium uppercase tracking-wide text-slate-500">
                  <span>Daily Avg Spend</span>
                  <WalletIcon className="h-4 w-4 text-slate-500" />
                </CardDescription>
                <CardTitle className="text-2xl font-bold text-slate-900">
                  {formatINR(report.kpis.dailyAvgSpend)}
                  <span className="ml-1 text-xs font-normal text-slate-400">
                    /day
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0 text-xs text-slate-500">
                Across {report.kpis.transactionCount}{" "}
                {report.kpis.transactionCount === 1
                  ? "transaction"
                  : "transactions"}
              </CardContent>
            </Card>
          </div>

          {/* Row 1: Cashflow Bar Chart + Category Breakdown Donut */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="border-slate-200 bg-white">
              <CardHeader className="flex flex-row items-start justify-between gap-2 pb-2">
                <div>
                  <CardTitle className="text-base font-semibold text-slate-900">
                    {isWalletScoped
                      ? "Wallet Allocations vs Spending"
                      : "Income vs Spending Cashflow"}
                  </CardTitle>
                  <CardDescription className="text-xs">
                    Grouped by{" "}
                    {report.bucketGranularity === "week" ? "week" : "month"}{" "}
                    over {report.range.label}
                  </CardDescription>
                </div>
                <div className="flex items-center gap-3 text-xs text-slate-500">
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
                    {inflowSeriesName}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" />
                    Spending
                  </span>
                </div>
              </CardHeader>
              <CardContent>
                {!isClient ? (
                  <ChartSkeleton heightClass="h-68" />
                ) : (
                  <div className="h-68 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={report.cashflowSeries}
                        margin={{ top: 10, right: 8, left: -8, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="#e2e8f0"
                        />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: "#64748b" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          tickFormatter={formatCompactINR}
                          tick={{ fontSize: 11, fill: "#64748b" }}
                          axisLine={false}
                          tickLine={false}
                          width={54}
                        />
                        <Tooltip
                          cursor={{ fill: "#f8fafc" }}
                          content={
                            <CashflowTooltip inflowLabel={inflowSeriesName} />
                          }
                        />
                        <Bar
                          dataKey="income"
                          name={inflowSeriesName}
                          fill="#10b981"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={32}
                        />
                        <Bar
                          dataKey="expenses"
                          name="Spending"
                          fill="#f43f5e"
                          radius={[4, 4, 0, 0]}
                          maxBarSize={32}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-slate-200 bg-white">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-semibold text-slate-900">
                  Category Breakdown
                </CardTitle>
                <CardDescription className="text-xs">
                  Net expenses after refunds by category
                </CardDescription>
              </CardHeader>
              <CardContent>
                {report.categoryBreakdown.length === 0 ? (
                  <div className="flex h-68 items-center justify-center text-sm text-slate-400">
                    No expenses recorded in this period.
                  </div>
                ) : (
                  <div className="grid items-center gap-4 sm:grid-cols-12">
                    <div className="relative h-56 sm:col-span-5">
                      {!isClient ? (
                        <ChartSkeleton heightClass="h-56" />
                      ) : (
                        <>
                          <ResponsiveContainer width="100%" height="100%">
                            <PieChart>
                              <Pie
                                data={report.categoryBreakdown}
                                dataKey="amount"
                                nameKey="name"
                                cx="50%"
                                cy="50%"
                                innerRadius={54}
                                outerRadius={82}
                                paddingAngle={2}
                                stroke="none"
                              >
                                {report.categoryBreakdown.map((slice) => (
                                  <Cell
                                    key={slice.categoryId}
                                    fill={slice.color}
                                  />
                                ))}
                              </Pie>
                              <Tooltip content={<CategoryTooltip />} />
                            </PieChart>
                          </ResponsiveContainer>
                          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                            <span className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                              Total
                            </span>
                            <span className="text-sm font-bold text-slate-900">
                              {formatCompactINR(report.kpis.netExpenses)}
                            </span>
                          </div>
                        </>
                      )}
                    </div>

                    <div className="max-h-60 space-y-2.5 overflow-y-auto pr-1 sm:col-span-7">
                      {report.categoryBreakdown.map((slice) => (
                        <div
                          key={slice.categoryId}
                          className="flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className="h-2.5 w-2.5 shrink-0 rounded-full"
                              style={{ backgroundColor: slice.color }}
                            />
                            <span className="text-slate-600">
                              <CategoryIcon
                                name={slice.icon}
                                className="h-3.5 w-3.5"
                              />
                            </span>
                            <span className="truncate font-medium text-slate-800">
                              {slice.name}
                            </span>
                            <span className="shrink-0 text-slate-400">
                              ({slice.count})
                            </span>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="text-slate-500">
                              {slice.percentage}%
                            </span>
                            <span className="font-semibold text-slate-900">
                              {formatINR(slice.amount)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Row 2: Spending Trend + Payment Methods & Source Split */}
          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="border-slate-200 bg-white">
              <CardHeader className="flex flex-col gap-2 pb-2 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <CardTitle className="text-base font-semibold text-slate-900">
                    Spending Trend
                  </CardTitle>
                  <CardDescription className="text-xs">
                    {report.range.dayCount <= 90 ? "Daily" : "Weekly"} spend
                    trajectory
                  </CardDescription>
                </div>
                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
                  <Button
                    type="button"
                    size="sm"
                    variant={trendMode === "source" ? "default" : "ghost"}
                    className={cn(
                      "h-7 px-2.5 text-xs",
                      trendMode === "source"
                        ? "bg-white text-slate-900 shadow-xs hover:bg-white"
                        : "text-slate-600"
                    )}
                    onClick={() => setTrendMode("source")}
                  >
                    By Source
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant={trendMode === "cumulative" ? "default" : "ghost"}
                    className={cn(
                      "h-7 px-2.5 text-xs",
                      trendMode === "cumulative"
                        ? "bg-white text-slate-900 shadow-xs hover:bg-white"
                        : "text-slate-600"
                    )}
                    onClick={() => setTrendMode("cumulative")}
                  >
                    Cumulative
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                {!isClient ? (
                  <ChartSkeleton heightClass="h-64" />
                ) : (
                  <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart
                        data={report.spendTrend}
                        margin={{ top: 10, right: 8, left: -8, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient
                            id="walletTrendFill"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop
                              offset="5%"
                              stopColor="#10b981"
                              stopOpacity={0.28}
                            />
                            <stop
                              offset="95%"
                              stopColor="#10b981"
                              stopOpacity={0.02}
                            />
                          </linearGradient>
                          <linearGradient
                            id="bankTrendFill"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop
                              offset="5%"
                              stopColor="#0ea5e9"
                              stopOpacity={0.25}
                            />
                            <stop
                              offset="95%"
                              stopColor="#0ea5e9"
                              stopOpacity={0.02}
                            />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          strokeDasharray="3 3"
                          vertical={false}
                          stroke="#e2e8f0"
                        />
                        <XAxis
                          dataKey="label"
                          tick={{ fontSize: 11, fill: "#64748b" }}
                          axisLine={false}
                          tickLine={false}
                          minTickGap={22}
                        />
                        <YAxis
                          tickFormatter={formatCompactINR}
                          tick={{ fontSize: 11, fill: "#64748b" }}
                          axisLine={false}
                          tickLine={false}
                          width={54}
                        />
                        <Tooltip content={<TrendTooltip mode={trendMode} />} />
                        {trendMode === "cumulative" ? (
                          <Area
                            type="monotone"
                            dataKey="cumulativeSpend"
                            name="Cumulative Spend"
                            stroke="#10b981"
                            strokeWidth={2}
                            fill="url(#walletTrendFill)"
                          />
                        ) : (
                          <>
                            <Area
                              type="monotone"
                              dataKey="walletSpend"
                              name="Spending Wallets"
                              stroke="#10b981"
                              strokeWidth={2}
                              fill="url(#walletTrendFill)"
                            />
                            <Area
                              type="monotone"
                              dataKey="bankSpend"
                              name={bankLabel}
                              stroke="#0ea5e9"
                              strokeWidth={2}
                              fill="url(#bankTrendFill)"
                            />
                          </>
                        )}
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            <Card className="border-slate-200 bg-white">
              <CardHeader className="pb-2">
                <CardTitle className="text-base font-semibold text-slate-900">
                  Payment Methods &amp; Source Split
                </CardTitle>
                <CardDescription className="text-xs">
                  How you pay (UPI, Cash, Card, Bank) and recurring vs
                  discretionary mix
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-5">
                {!isClient ? (
                  <ChartSkeleton heightClass="h-44" />
                ) : (
                  <div className="h-44 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={report.paymentMethodBreakdown}
                        layout="vertical"
                        margin={{ top: 4, right: 16, left: 0, bottom: 0 }}
                      >
                        <CartesianGrid
                          strokeDasharray="3 3"
                          horizontal={false}
                          stroke="#e2e8f0"
                        />
                        <XAxis
                          type="number"
                          tickFormatter={formatCompactINR}
                          tick={{ fontSize: 11, fill: "#64748b" }}
                          axisLine={false}
                          tickLine={false}
                        />
                        <YAxis
                          type="category"
                          dataKey="method"
                          tick={{ fontSize: 12, fill: "#334155", fontWeight: 500 }}
                          axisLine={false}
                          tickLine={false}
                          width={50}
                        />
                        <Tooltip
                          cursor={{ fill: "#f8fafc" }}
                          content={<PaymentMethodTooltip />}
                        />
                        <Bar dataKey="amount" radius={[0, 4, 4, 0]} barSize={20}>
                          {report.paymentMethodBreakdown.map((item) => (
                            <Cell
                              key={item.method}
                              fill={PAYMENT_METHOD_COLORS[item.method]}
                            />
                          ))}
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}

                <div className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1 font-medium text-slate-700">
                        <WalletIcon className="h-3.5 w-3.5 text-emerald-600" />
                        Wallets vs {bankLabel}
                      </span>
                      <span className="text-slate-500">
                        {walletSharePct}% / {bankSharePct}%
                      </span>
                    </div>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="bg-emerald-500 transition-all"
                        style={{ width: `${walletSharePct}%` }}
                      />
                      <div
                        className="bg-sky-500 transition-all"
                        style={{ width: `${bankSharePct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>Wallets: {formatINR(report.kpis.walletNetExpenses)}</span>
                      <span>Bank: {formatINR(report.kpis.bankNetExpenses)}</span>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1 font-medium text-slate-700">
                        <Repeat className="h-3.5 w-3.5 text-indigo-600" />
                        Recurring vs Everyday
                      </span>
                      <span className="text-slate-500">
                        {recurringSharePct}% recurring
                      </span>
                    </div>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="bg-indigo-500 transition-all"
                        style={{ width: `${recurringSharePct}%` }}
                      />
                      <div
                        className="bg-amber-400 transition-all"
                        style={{
                          width: `${
                            report.kpis.netExpenses > 0
                              ? Math.max(0, 100 - recurringSharePct)
                              : 0
                          }%`,
                        }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500">
                      <span>
                        Recurring: {formatINR(report.kpis.recurringBankExpenses)}
                      </span>
                      <span>
                        Other: {formatINR(report.kpis.discretionaryExpenses)}
                      </span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>

          {/* Row 3: Top Expenses */}
          <Card className="border-slate-200 bg-white">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base font-semibold text-slate-900">
                  Top Expenses
                </CardTitle>
                <CardDescription className="text-xs">
                  Largest single expenses within {report.range.label}
                </CardDescription>
              </div>
              <Link
                href="/transactions"
                className={buttonVariants({ variant: "ghost", size: "sm" })}
              >
                View all
              </Link>
            </CardHeader>
            <CardContent>
              {report.topExpenses.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">
                  No expense entries in this filtered range.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {report.topExpenses.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <CategoryIconBadge
                          icon={item.categoryIcon}
                          color={item.categoryColor}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate text-sm font-medium text-slate-900">
                              {item.note?.trim() || item.categoryName}
                            </span>
                            {item.isRecurring ? (
                              <Badge
                                variant="outline"
                                className="gap-1 border-indigo-200 bg-indigo-50 text-[10px] text-indigo-700"
                              >
                                <Repeat className="h-2.5 w-2.5" />
                                Recurring
                              </Badge>
                            ) : null}
                          </div>
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span>{formatDateLabel(item.date)}</span>
                            <span>·</span>
                            <span>{item.categoryName}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 pl-10 sm:justify-end sm:pl-0">
                        <div className="flex items-center gap-1.5">
                          <Badge
                            variant="outline"
                            className={cn(
                              "gap-1 text-[11px]",
                              item.spendingSource === "wallet"
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                : "border-sky-200 bg-sky-50 text-sky-700"
                            )}
                          >
                            {item.spendingSource === "wallet" ? (
                              <WalletIcon className="h-3 w-3" />
                            ) : (
                              <Building2 className="h-3 w-3" />
                            )}
                            {item.sourceLabel}
                          </Badge>
                          <Badge variant="outline" className="text-[11px]">
                            {item.paymentMethod}
                          </Badge>
                        </div>
                        <span className="min-w-20 text-right text-sm font-semibold text-slate-900">
                          {formatINR(item.amount)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
