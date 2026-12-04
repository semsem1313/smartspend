"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  ArchiveRestore,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Building2,
  Pencil,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
  Wallet as WalletIcon,
} from "lucide-react";
import { toast } from "sonner";
import {
  deleteOrArchiveWallet,
  restoreWallet,
} from "@/app/(app)/wallets/actions";
import { BankAccountDialog } from "@/components/bank-wallet/bank-account-dialog";
import { BankIncomeDialog } from "@/components/bank-wallet/bank-income-dialog";
import { PrimaryBankSetupCard } from "@/components/bank-wallet/primary-bank-setup-card";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { WalletEntryDialog } from "@/components/wallets/wallet-entry-dialog";
import { WalletFormDialog } from "@/components/wallets/wallet-form-dialog";
import {
  generateBankInsights,
  generateWalletInsights,
} from "@/lib/finance/insights-engine";
import type {
  BankAccount,
  Category,
  Transaction,
  Wallet,
  WalletEntry,
  WalletEntryType,
} from "@/lib/finance/types";
import {
  computeConsolidatedSummary,
  computeWalletMetrics,
  round2,
} from "@/lib/finance/wallet-engine";
import { formatDateLabel, formatINR, todayISODate } from "@/lib/format";
import { cn } from "@/lib/utils";

interface BankWalletManagerProps {
  primaryBank: BankAccount | null;
  wallets: Wallet[];
  walletEntries: WalletEntry[];
  transactions: Transaction[];
  categories: Category[];
}

export function BankWalletManager({
  primaryBank,
  wallets,
  walletEntries,
  transactions,
  categories,
}: BankWalletManagerProps) {
  const [bankEditOpen, setBankEditOpen] = useState(false);
  const [bankEditKey, setBankEditKey] = useState(0);
  const [incomeOpen, setIncomeOpen] = useState(false);
  const [incomeKey, setIncomeKey] = useState(0);

  const [walletFormOpen, setWalletFormOpen] = useState(false);
  const [walletFormKey, setWalletFormKey] = useState(0);
  const [editingWallet, setEditingWallet] = useState<Wallet | null>(null);

  const [entryCounter, setEntryCounter] = useState(0);
  const [entryState, setEntryState] = useState<{
    wallet: Wallet;
    balance: number;
    entryType: WalletEntryType;
    amount?: number;
    note?: string;
    key: number;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<Wallet | null>(null);
  const [isPending, startTransition] = useTransition();

  const today = todayISODate();

  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const activeWallets = useMemo(
    () => wallets.filter((w) => !w.archived_at),
    [wallets]
  );
  const archivedWallets = useMemo(
    () => wallets.filter((w) => Boolean(w.archived_at)),
    [wallets]
  );

  const metricsByWalletId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeWalletMetrics>>();
    for (const w of wallets) {
      map.set(w.id, computeWalletMetrics(w, walletEntries, transactions, today));
    }
    return map;
  }, [wallets, walletEntries, transactions, today]);

  const activeMetrics = useMemo(
    () =>
      activeWallets
        .map((w) => metricsByWalletId.get(w.id))
        .filter((m): m is NonNullable<typeof m> => Boolean(m)),
    [activeWallets, metricsByWalletId]
  );

  const summary = useMemo(
    () =>
      computeConsolidatedSummary(
        wallets,
        walletEntries,
        transactions,
        today,
        primaryBank
      ),
    [wallets, walletEntries, transactions, today, primaryBank]
  );

  const bankTransactions = useMemo(
    () =>
      transactions
        .filter((t) => t.spending_source === "bank")
        .slice(0, 6),
    [transactions]
  );

  const periodWalletSpent = round2(
    activeMetrics.reduce((s, m) => s + m.periodNetSpent, 0)
  );
  const periodWalletLimit = round2(
    activeMetrics.reduce((s, m) => s + m.spendingLimit, 0)
  );

  const walletInsights = useMemo(
    () =>
      generateWalletInsights(activeMetrics, transactions, categories, today),
    [activeMetrics, transactions, categories, today]
  );
  const bankInsights = useMemo(
    () => generateBankInsights(transactions, categories, summary, primaryBank),
    [transactions, categories, summary, primaryBank]
  );

  if (!primaryBank) {
    return <PrimaryBankSetupCard />;
  }

  function openCreateWallet() {
    setEditingWallet(null);
    setWalletFormKey((k) => k + 1);
    setWalletFormOpen(true);
  }

  function openEditWallet(wallet: Wallet) {
    setEditingWallet(wallet);
    setWalletFormKey((k) => k + 1);
    setWalletFormOpen(true);
  }

  function openEntry(
    wallet: Wallet,
    balance: number,
    entryType: WalletEntryType,
    amount?: number,
    note?: string
  ) {
    const nextKey = entryCounter + 1;
    setEntryCounter(nextKey);
    setEntryState({
      wallet,
      balance,
      entryType,
      amount,
      note,
      key: nextKey,
    });
  }

  function confirmDeleteOrArchive() {
    const target = deleteTarget;
    if (!target) return;
    setDeleteTarget(null);

    startTransition(async () => {
      const res = await deleteOrArchiveWallet(target.id);
      if (res.ok) {
        toast.success(
          res.data.archived
            ? `"${target.name}" archived to preserve transaction history`
            : `"${target.name}" deleted`
        );
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleRestore(wallet: Wallet) {
    startTransition(async () => {
      const res = await restoreWallet(wallet.id);
      if (res.ok) {
        toast.success(`"${wallet.name}" restored`);
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <div className="space-y-8">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200/90 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">
            Total Actual Funds
          </p>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {formatINR(summary.totalActualFunds)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Bank ({formatINR(summary.bankBalance)}) + Wallets (
            {formatINR(summary.totalWalletBalance)})
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-4">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>{primaryBank.name}</span>
            <Building2 className="h-4 w-4 text-slate-400" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
            {formatINR(summary.bankBalance)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Available to spend or allocate
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
          <div className="flex items-center justify-between text-xs font-medium text-emerald-700">
            <span>Total Wallet Balance</span>
            <WalletIcon className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-1.5 text-2xl font-bold text-emerald-800 tabular-nums">
            {formatINR(summary.totalWalletBalance)}
          </p>
          <p className="mt-0.5 text-xs text-emerald-700">
            Across {activeWallets.length} active{" "}
            {activeWallets.length === 1 ? "wallet" : "wallets"}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/90 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">
            Current Period Wallet Spend
          </p>
          <p className="mt-1.5 text-2xl font-bold text-rose-600 tabular-nums">
            {formatINR(periodWalletSpent)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            Of {formatINR(periodWalletLimit)} combined wallet limit
          </p>
        </div>
      </div>

      {/* SECTION 1: PRIMARY BANK ACCOUNT */}
      <section aria-labelledby="primary-bank-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-slate-900 text-white">
              <Building2 className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="primary-bank-heading"
                className="text-lg font-bold text-slate-900"
              >
                Primary Bank — {primaryBank.name}
              </h2>
              <p className="text-xs text-slate-500">
                Receive income here, fund virtual wallets, and track recurring
                subscriptions &amp; fixed bank bills.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={() => {
                setIncomeKey((k) => k + 1);
                setIncomeOpen(true);
              }}
              className="h-9 cursor-pointer bg-emerald-600 px-3.5 text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              Add Income
            </Button>
            <Button
              variant="outline"
              onClick={() => {
                setBankEditKey((k) => k + 1);
                setBankEditOpen(true);
              }}
              className="h-9 cursor-pointer bg-white px-3.5"
            >
              <Pencil className="h-3.5 w-3.5" />
              Edit Bank
            </Button>
          </div>
        </div>

        <div className="grid gap-4 lg:grid-cols-12">
          <Card className="border-slate-200/90 bg-white lg:col-span-5">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-semibold text-slate-700">
                Bank Cashflow Summary
              </CardTitle>
              <CardDescription>
                Opening balance ({formatINR(summary.initialBankBalance)}) +
                income − direct bank expenses − net wallet allocations
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-[11px] font-medium text-slate-500">
                    Available Balance
                  </p>
                  <p className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
                    {formatINR(summary.bankBalance)}
                  </p>
                </div>
                <div className="rounded-xl bg-emerald-50/70 p-3">
                  <p className="text-[11px] font-medium text-emerald-700">
                    Total Income Received
                  </p>
                  <p className="mt-0.5 text-lg font-bold text-emerald-800 tabular-nums">
                    {formatINR(summary.bankIncome)}
                  </p>
                </div>
                <div className="rounded-xl bg-rose-50/60 p-3">
                  <p className="text-[11px] font-medium text-rose-700">
                    Bank Expenses (Net)
                  </p>
                  <p className="mt-0.5 text-lg font-bold text-rose-700 tabular-nums">
                    {formatINR(summary.bankNetExpenses)}
                  </p>
                </div>
                <div className="rounded-xl bg-indigo-50/70 p-3">
                  <p className="text-[11px] font-medium text-indigo-700">
                    Recurring Bills / Mo
                  </p>
                  <p className="mt-0.5 text-lg font-bold text-indigo-800 tabular-nums">
                    {formatINR(summary.monthlyRecurringBankTotal)}
                  </p>
                </div>
              </div>

              {summary.upcomingRecurringBankPayments.length > 0 ? (
                <div className="space-y-1.5 rounded-xl border border-slate-100 p-3">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <Repeat className="h-3.5 w-3.5 text-indigo-600" />
                    Upcoming Recurring Bank Payments
                  </p>
                  <ul className="divide-y divide-slate-100">
                    {summary.upcomingRecurringBankPayments
                      .slice(0, 3)
                      .map((item) => (
                        <li
                          key={item.transaction.id}
                          className="flex items-center justify-between py-1.5 text-xs"
                        >
                          <span className="truncate text-slate-700">
                            {item.transaction.note || "Recurring payment"} ·{" "}
                            <span className="text-slate-400">
                              {formatDateLabel(item.nextDueDate)}
                            </span>
                          </span>
                          <span className="shrink-0 font-semibold text-slate-900 tabular-nums">
                            {formatINR(item.transaction.amount)}
                          </span>
                        </li>
                      ))}
                  </ul>
                </div>
              ) : null}

              {bankInsights[0] ? (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 text-xs">
                  <p className="font-semibold text-slate-800">
                    {bankInsights[0].title}
                  </p>
                  <p className="mt-0.5 text-slate-600">
                    {bankInsights[0].message}
                  </p>
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card className="border-slate-200/90 bg-white lg:col-span-7">
            <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
              <div>
                <CardTitle className="text-sm font-semibold text-slate-700">
                  Recent Primary Bank Activity
                </CardTitle>
                <CardDescription>
                  Bank income, subscriptions, and direct bank expenses (synced
                  with Transactions).
                </CardDescription>
              </div>
              <Link
                href="/transactions"
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                View all in Transactions →
              </Link>
            </CardHeader>
            <CardContent>
              {bankTransactions.length === 0 ? (
                <div className="flex flex-col items-center gap-2 py-8 text-center">
                  <p className="text-sm font-medium text-slate-700">
                    No bank transactions recorded yet
                  </p>
                  <p className="max-w-sm text-xs text-slate-500">
                    Click &ldquo;Add Income&rdquo; when you receive an allowance
                    or stipend, or log recurring bills like Spotify under{" "}
                    {primaryBank.name}.
                  </p>
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {bankTransactions.map((t) => {
                    const cat = t.category_id
                      ? categoryById.get(t.category_id)
                      : undefined;
                    return (
                      <li
                        key={t.id}
                        className="flex items-center gap-3 py-2.5 text-sm"
                      >
                        <CategoryIconBadge
                          icon={cat?.icon}
                          color={cat?.color}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-slate-900">
                            {t.note || cat?.name || "Bank transaction"}
                          </p>
                          <p className="text-xs text-slate-500">
                            {formatDateLabel(t.date)} ·{" "}
                            {cat?.name ?? "Uncategorised"} · {t.payment_method}
                            {t.is_recurring ? ` · Recurring (${t.recurrence})` : ""}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "shrink-0 font-semibold tabular-nums",
                            t.type === "income"
                              ? "text-emerald-600"
                              : t.type === "refund"
                                ? "text-sky-600"
                                : "text-rose-600"
                          )}
                        >
                          {t.type === "expense" ? "-" : "+"}
                          {formatINR(t.amount)}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </section>

      {/* SECTION 2: VIRTUAL SPENDING WALLETS */}
      <section aria-labelledby="virtual-wallets-heading" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-600 text-white">
              <WalletIcon className="h-4 w-4" />
            </span>
            <div>
              <h2
                id="virtual-wallets-heading"
                className="text-lg font-bold text-slate-900"
              >
                Virtual Spending Wallets
              </h2>
              <p className="text-xs text-slate-500">
                Allocate money from {primaryBank.name} (available:{" "}
                <strong>{formatINR(summary.bankBalance)}</strong>) into
                controlled weekly or monthly spending budgets.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              onClick={openCreateWallet}
              className="h-9 cursor-pointer bg-emerald-600 px-3.5 text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              Create Wallet
            </Button>
            <Link
              href="/transactions"
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "h-9 bg-white px-3.5"
              )}
            >
              <ArrowDownRight className="h-3.5 w-3.5" />
              Log Wallet Spend
            </Link>
          </div>
        </div>

        {activeMetrics.length === 0 ? (
          <Card className="border-dashed border-emerald-300 bg-emerald-50/30">
            <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
                <WalletIcon className="h-6 w-6" />
              </span>
              <div>
                <p className="text-base font-semibold text-slate-900">
                  Create your first Virtual Wallet
                </p>
                <p className="mt-1 max-w-md text-sm text-slate-600">
                  Allocate part of your {primaryBank.name} balance (e.g., ₹500
                  for a &ldquo;Daily Spending&rdquo; weekly wallet) to control
                  chai, mess, and small shopping spends separately from
                  subscriptions.
                </p>
              </div>
              <Button
                onClick={openCreateWallet}
                className="h-10 cursor-pointer bg-emerald-600 px-5 text-white hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" />
                Create Wallet
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {activeMetrics.map((m) => {
              const { wallet, cycle } = m;
              const barWidth = Math.min(100, Math.max(0, m.utilizationPct));
              const barTone =
                m.utilizationPct >= 100
                  ? "bg-rose-500"
                  : m.utilizationPct >= 70
                    ? "bg-amber-500"
                    : "bg-emerald-600";

              return (
                <Card
                  key={wallet.id}
                  className="border-slate-200/90 bg-white transition-shadow hover:shadow-md"
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
                          style={{ backgroundColor: wallet.color }}
                        >
                          <WalletIcon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <CardTitle className="truncate text-base font-bold text-slate-900">
                              {wallet.name}
                            </CardTitle>
                            <Badge
                              variant="outline"
                              className="text-[11px] capitalize"
                            >
                              {wallet.budget_period === "custom"
                                ? `${cycle.totalDays}d cycle`
                                : wallet.budget_period}
                            </Badge>
                          </div>
                          <CardDescription className="truncate text-xs">
                            {wallet.description ||
                              `${formatDateLabel(cycle.startDate)} – ${formatDateLabel(cycle.endDate)}`}
                          </CardDescription>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          onClick={() => openEditWallet(wallet)}
                          aria-label={`Edit ${wallet.name}`}
                          className="cursor-pointer text-slate-400 hover:text-slate-700"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          disabled={isPending}
                          onClick={() => setDeleteTarget(wallet)}
                          aria-label={`Delete or archive ${wallet.name}`}
                          className="cursor-pointer text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>

                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3">
                      <div>
                        <p className="text-[11px] font-medium text-slate-500">
                          Available
                        </p>
                        <p className="mt-0.5 text-lg font-bold text-emerald-700 tabular-nums">
                          {formatINR(m.periodAvailableBalance)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-slate-500">
                          Allocated
                        </p>
                        <p className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
                          {formatINR(m.startingBalance + m.periodAllocated)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-slate-500">
                          Spent
                        </p>
                        <p className="mt-0.5 text-lg font-bold text-rose-600 tabular-nums">
                          {formatINR(m.periodNetSpent)}
                        </p>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-600">
                          {m.utilizationPct}% of {formatINR(m.spendingLimit)}{" "}
                          limit used
                        </span>
                        <span className="text-slate-500">
                          {m.remainingBudget >= 0
                            ? `${formatINR(m.remainingBudget)} budget left`
                            : `${formatINR(Math.abs(m.remainingBudget))} over`}
                        </span>
                      </div>
                      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                        <div
                          className={cn(
                            "h-full rounded-full transition-all",
                            barTone
                          )}
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs text-slate-600">
                      <div className="rounded-lg border border-slate-100 px-3 py-2">
                        <span className="text-slate-400">Avg daily spend</span>
                        <p className="mt-0.5 font-semibold text-slate-800">
                          {formatINR(m.avgDailySpend)}/day
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-100 px-3 py-2">
                        <span className="text-slate-400">
                          Cycle time left
                        </span>
                        <p className="mt-0.5 font-semibold text-slate-800">
                          {cycle.remainingDays} days remaining
                        </p>
                      </div>
                    </div>

                    {m.unrolledSurplus > 0 ? (
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs">
                        <span className="text-amber-900">
                          Unused prior surplus:{" "}
                          <strong>{formatINR(m.unrolledSurplus)}</strong>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            openEntry(
                              wallet,
                              m.totalLifetimeBalance,
                              "withdrawal",
                              m.unrolledSurplus,
                              `Return unused cycle surplus to ${primaryBank.name}`
                            )
                          }
                          className="cursor-pointer font-semibold text-amber-800 underline hover:text-amber-950"
                        >
                          Return to bank
                        </button>
                      </div>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          openEntry(wallet, m.totalLifetimeBalance, "allocation")
                        }
                        className="cursor-pointer border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                      >
                        <ArrowUpRight className="h-3.5 w-3.5" />
                        Allocate from Bank
                      </Button>
                      <Link
                        href={`/bank-wallet/${wallet.id}`}
                        className={cn(
                          buttonVariants({ size: "sm", variant: "ghost" }),
                          "ml-auto text-slate-700 hover:bg-slate-100"
                        )}
                      >
                        Open details
                        <ArrowRight className="h-3.5 w-3.5" />
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}

        <Card className="border-emerald-200/80 bg-gradient-to-br from-emerald-50/50 to-white">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-emerald-600" />
                <CardTitle className="text-base font-semibold text-slate-900">
                  Wallet Spending Insights
                </CardTitle>
              </div>
              <Link
                href="/insights"
                className="text-xs font-semibold text-emerald-700 hover:underline"
              >
                Ask AI &amp; compare sources →
              </Link>
            </div>
            <CardDescription>
              Tracks wallet microtransactions separately from your{" "}
              {primaryBank.name} recurring bills.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="grid gap-2.5 sm:grid-cols-2">
              {walletInsights.slice(0, 4).map((insight) => (
                <li
                  key={insight.id}
                  className="rounded-xl border border-slate-200/80 bg-white p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900">
                      {insight.title}
                    </p>
                    {insight.metric ? (
                      <Badge
                        variant="secondary"
                        className={cn(
                          "text-[10px]",
                          insight.severity === "warning"
                            ? "bg-amber-100 text-amber-800"
                            : insight.severity === "positive"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-100 text-slate-700"
                        )}
                      >
                        {insight.metric}
                      </Badge>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {insight.message}
                  </p>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>

        {archivedWallets.length > 0 ? (
          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Archived Wallets (History Preserved)
            </h3>
            <Card className="border-slate-200/80 bg-white">
              <ul className="divide-y divide-slate-100">
                {archivedWallets.map((w) => {
                  const m = metricsByWalletId.get(w.id);
                  return (
                    <li
                      key={w.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"
                    >
                      <div>
                        <p className="font-medium text-slate-800">{w.name}</p>
                        <p className="text-xs text-slate-500">
                          {m?.transactionCount ?? 0} transactions · Balance:{" "}
                          {formatINR(m?.totalLifetimeBalance ?? 0)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Link
                          href={`/bank-wallet/${w.id}`}
                          className="text-xs font-medium text-slate-600 hover:underline"
                        >
                          View history
                        </Link>
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={isPending}
                          onClick={() => handleRestore(w)}
                          className="cursor-pointer"
                        >
                          <ArchiveRestore className="h-3.5 w-3.5" />
                          Restore
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          </div>
        ) : null}
      </section>

      <BankAccountDialog
        key={bankEditKey}
        open={bankEditOpen}
        onOpenChange={setBankEditOpen}
        bank={primaryBank}
      />

      <BankIncomeDialog
        key={incomeKey}
        open={incomeOpen}
        onOpenChange={setIncomeOpen}
        bankName={primaryBank.name}
        categories={categories}
      />

      <WalletFormDialog
        key={walletFormKey}
        open={walletFormOpen}
        onOpenChange={setWalletFormOpen}
        initial={editingWallet}
        availableBankBalance={summary.bankBalance}
        bankName={primaryBank.name}
      />

      {entryState ? (
        <WalletEntryDialog
          key={entryState.key}
          open={true}
          onOpenChange={(open) => {
            if (!open) setEntryState(null);
          }}
          wallet={entryState.wallet}
          currentBalance={entryState.balance}
          availableBankBalance={summary.bankBalance}
          bankName={primaryBank.name}
          initialEntryType={entryState.entryType}
          initialAmount={entryState.amount}
          initialNote={entryState.note}
        />
      ) : null}

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold">
              Remove &ldquo;{deleteTarget?.name}&rdquo;?
            </DialogTitle>
            <DialogDescription>
              If this wallet has transactions or transfer entries, it will be
              archived so your financial history stays accurate. Empty wallets
              are deleted permanently.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              className="cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              onClick={confirmDeleteOrArchive}
              className="cursor-pointer bg-rose-600 text-white hover:bg-rose-700"
            >
              Confirm
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
