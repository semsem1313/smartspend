"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  createTransaction,
  deleteTransaction,
  updateTransaction,
} from "@/app/(app)/transactions/actions";
import { deleteWalletEntry } from "@/app/(app)/wallets/actions";
import { CategoryIconBadge } from "@/components/transactions/category-icon-badge";
import { TransactionFormDialog } from "@/components/transactions/transaction-form-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { WalletEntryDialog } from "@/components/wallets/wallet-entry-dialog";
import { WalletFormDialog } from "@/components/wallets/wallet-form-dialog";
import { generateWalletInsights } from "@/lib/finance/insights-engine";
import type { TransactionInput } from "@/lib/finance/schemas";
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
} from "@/lib/finance/wallet-engine";
import { formatDateLabel, formatINR, todayISODate } from "@/lib/format";
import { cn } from "@/lib/utils";

interface WalletDetailViewProps {
  wallet: Wallet;
  primaryBank?: BankAccount | null;
  allWallets: Wallet[];
  walletEntries: WalletEntry[];
  allTransactions: Transaction[];
  categories: Category[];
}

export function WalletDetailView({
  wallet,
  primaryBank = null,
  allWallets,
  walletEntries,
  allTransactions,
  categories,
}: WalletDetailViewProps) {
  const [editOpen, setEditOpen] = useState(false);
  const [editKey, setEditKey] = useState(0);
  const [entryOpen, setEntryOpen] = useState(false);
  const [entryKey, setEntryKey] = useState(0);
  const [entryType, setEntryType] = useState<WalletEntryType>("allocation");
  const [entryPresetAmt, setEntryPresetAmt] = useState<number | undefined>();
  const [entryPresetNote, setEntryPresetNote] = useState("");

  const [txOpen, setTxOpen] = useState(false);
  const [txKey, setTxKey] = useState(0);
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);

  const [isPending, startTransition] = useTransition();
  const today = todayISODate();

  const metrics = useMemo(
    () => computeWalletMetrics(wallet, walletEntries, allTransactions, today),
    [wallet, walletEntries, allTransactions, today]
  );

  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const thisWalletEntries = useMemo(
    () =>
      walletEntries
        .filter((e) => e.wallet_id === wallet.id)
        .sort((a, b) =>
          a.date === b.date
            ? b.created_at.localeCompare(a.created_at)
            : b.date.localeCompare(a.date)
        ),
    [walletEntries, wallet.id]
  );

  const thisWalletTxns = useMemo(
    () =>
      allTransactions
        .filter((t) => t.spending_source === "wallet" && t.wallet_id === wallet.id)
        .sort((a, b) =>
          a.date === b.date
            ? b.created_at.localeCompare(a.created_at)
            : b.date.localeCompare(a.date)
        ),
    [allTransactions, wallet.id]
  );

  const walletBalances = useMemo(() => {
    const map: Record<string, number> = {};
    for (const w of allWallets) {
      map[w.id] = computeWalletMetrics(w, walletEntries, allTransactions, today)
        .periodAvailableBalance;
    }
    return map;
  }, [allWallets, walletEntries, allTransactions, today]);

  const summary = useMemo(
    () =>
      computeConsolidatedSummary(
        allWallets,
        walletEntries,
        allTransactions,
        today,
        primaryBank
      ),
    [allWallets, walletEntries, allTransactions, today, primaryBank]
  );

  const insights = useMemo(
    () => generateWalletInsights([metrics], allTransactions, categories, today),
    [metrics, allTransactions, categories, today]
  );

  function openEntry(
    type: WalletEntryType,
    presetAmt?: number,
    presetNote = ""
  ) {
    setEntryType(type);
    setEntryPresetAmt(presetAmt);
    setEntryPresetNote(presetNote);
    setEntryKey((k) => k + 1);
    setEntryOpen(true);
  }

  function handleTxSubmit(input: TransactionInput) {
    const target = editingTx;
    startTransition(async () => {
      const res = target
        ? await updateTransaction(target.id, input)
        : await createTransaction(input);
      if (res.ok) {
        toast.success(target ? "Transaction updated" : "Transaction logged");
      } else {
        toast.error(res.error);
      }
    });
  }

  function handleDeleteTx(id: string) {
    startTransition(async () => {
      const res = await deleteTransaction(id);
      if (res.ok) toast.success("Transaction deleted");
      else toast.error(res.error);
    });
  }

  function handleDeleteEntry(id: string) {
    startTransition(async () => {
      const res = await deleteWalletEntry(id, wallet.id);
      if (res.ok) toast.success("Transfer entry removed");
      else toast.error(res.error);
    });
  }

  const barWidth = Math.min(100, Math.max(0, metrics.utilizationPct));
  const barTone =
    metrics.utilizationPct >= 100
      ? "bg-rose-500"
      : metrics.utilizationPct >= 70
        ? "bg-amber-500"
        : "bg-emerald-600";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Link
            href="/bank-wallet"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Bank &amp; Wallet
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className="inline-block h-3.5 w-3.5 rounded-full"
              style={{ backgroundColor: wallet.color }}
            />
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {wallet.name}
            </h1>
            <Badge variant="outline" className="capitalize">
              {wallet.budget_period === "custom"
                ? `${metrics.cycle.totalDays}-day cycle`
                : wallet.budget_period}
            </Badge>
            {wallet.archived_at ? (
              <Badge variant="secondary">Archived</Badge>
            ) : null}
          </div>
          <p className="text-xs text-slate-500">
            Cycle: {formatDateLabel(metrics.cycle.startDate)} –{" "}
            {formatDateLabel(metrics.cycle.endDate)} · Rollover:{" "}
            {wallet.rollover_policy === "carry_full"
              ? "Carry full remaining balance"
              : wallet.rollover_policy === "carry_partial"
                ? `Carry ${wallet.rollover_percent}%`
                : "Reset each cycle"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!wallet.archived_at ? (
            <>
              <Button
                onClick={() => {
                  setEditingTx(null);
                  setTxKey((k) => k + 1);
                  setTxOpen(true);
                }}
                className="h-9 cursor-pointer bg-emerald-600 px-3.5 text-white hover:bg-emerald-700"
              >
                <Plus className="h-4 w-4" />
                Log spend
              </Button>
              <Button
                variant="outline"
                onClick={() => openEntry("allocation")}
                className="h-9 cursor-pointer border-emerald-200 bg-white px-3.5 text-emerald-700 hover:bg-emerald-50"
              >
                <ArrowUpRight className="h-4 w-4" />
                Transfer / Adjust
              </Button>
            </>
          ) : null}
          <Button
            variant="outline"
            onClick={() => {
              setEditKey((k) => k + 1);
              setEditOpen(true);
            }}
            className="h-9 cursor-pointer bg-white px-3.5"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit wallet
          </Button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <MetricBox
          label="Available Balance"
          value={formatINR(metrics.periodAvailableBalance)}
          sub={`Lifetime balance: ${formatINR(metrics.totalLifetimeBalance)}`}
          tone="emerald"
        />
        <MetricBox
          label="Starting + Allocated"
          value={formatINR(metrics.startingBalance + metrics.periodAllocated)}
          sub={`Start ${formatINR(metrics.startingBalance)} · +${formatINR(metrics.periodAllocated)} added`}
        />
        <MetricBox
          label="Net Spent This Cycle"
          value={formatINR(metrics.periodNetSpent)}
          sub={
            metrics.periodRefunds > 0
              ? `${formatINR(metrics.periodGrossSpent)} spent − ${formatINR(metrics.periodRefunds)} refunded`
              : `${metrics.utilizationPct}% of ${formatINR(metrics.spendingLimit)} limit`
          }
          tone="rose"
        />
        <MetricBox
          label="Pace & Projection"
          value={`${formatINR(metrics.avgDailySpend)}/day`}
          sub={`Projected cycle total: ${formatINR(metrics.projectedTotalPeriodSpend)}`}
        />
      </div>

      <Card className="border-slate-200/80 bg-white">
        <CardContent className="space-y-2 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-700">
              Budget progress: {formatINR(metrics.periodNetSpent)} of{" "}
              {formatINR(metrics.spendingLimit)} ({metrics.utilizationPct}%)
            </span>
            <span className="text-slate-500">
              {metrics.remainingBudget >= 0
                ? `${formatINR(metrics.remainingBudget)} remaining in budget`
                : `${formatINR(Math.abs(metrics.remainingBudget))} over budget`}
            </span>
          </div>
          <div className="h-3 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={cn("h-full rounded-full transition-all", barTone)}
              style={{ width: `${barWidth}%` }}
            />
          </div>
          {metrics.unrolledSurplus > 0 ? (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <span>
                Unused prior-period balance preserved by your rollover rule:{" "}
                <strong>{formatINR(metrics.unrolledSurplus)}</strong>
              </span>
              <button
                type="button"
                onClick={() =>
                  openEntry(
                    "withdrawal",
                    metrics.unrolledSurplus,
                    "Return unused cycle surplus to Primary Bank"
                  )
                }
                className="cursor-pointer font-semibold underline"
              >
                Return to Primary Bank
              </button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className="border-emerald-200/80 bg-gradient-to-br from-emerald-50/50 to-white">
        <CardHeader className="pb-2">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-600" />
            <CardTitle className="text-base font-semibold">
              Insights for {wallet.name}
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-2.5 sm:grid-cols-2">
            {insights.map((item) => (
              <li
                key={item.id}
                className="rounded-xl border border-slate-200/80 bg-white p-3 text-xs"
              >
                <p className="font-semibold text-slate-900">{item.title}</p>
                <p className="mt-1 leading-relaxed text-slate-600">
                  {item.message}
                </p>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="border-slate-200/80 bg-white lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">
              Wallet Transactions ({thisWalletTxns.length})
            </CardTitle>
            <CardDescription>
              Microtransactions and refunds assigned to this wallet.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {thisWalletTxns.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No transactions assigned to {wallet.name} yet.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {thisWalletTxns.map((t) => {
                  const cat = t.category_id
                    ? categoryById.get(t.category_id)
                    : undefined;
                  return (
                    <li
                      key={t.id}
                      className="flex items-center gap-3 py-3 text-sm"
                    >
                      <CategoryIconBadge
                        icon={cat?.icon}
                        color={cat?.color}
                        size="sm"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="truncate font-medium text-slate-900">
                            {t.note || cat?.name || "Uncategorised"}
                          </p>
                          {t.type === "refund" ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-1.5 py-0.5 text-[10px] font-medium text-sky-700">
                              <RotateCcw className="h-2.5 w-2.5" />
                              Refund
                            </span>
                          ) : null}
                        </div>
                        <p className="text-xs text-slate-500">
                          {formatDateLabel(t.date)} · {cat?.name ?? "Uncategorised"} ·{" "}
                          {t.payment_method}
                        </p>
                      </div>
                      <span
                        className={cn(
                          "font-semibold tabular-nums",
                          t.type === "expense"
                            ? "text-rose-600"
                            : t.type === "refund"
                              ? "text-sky-600"
                              : "text-emerald-600"
                        )}
                      >
                        {t.type === "expense" ? "-" : "+"}
                        {formatINR(t.amount)}
                      </span>
                      <div className="flex shrink-0">
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          disabled={isPending}
                          onClick={() => {
                            setEditingTx(t);
                            setTxKey((k) => k + 1);
                            setTxOpen(true);
                          }}
                          aria-label="Edit transaction"
                          className="cursor-pointer text-slate-400 hover:text-slate-700"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          disabled={isPending}
                          onClick={() => handleDeleteTx(t.id)}
                          aria-label="Delete transaction"
                          className="cursor-pointer text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card className="border-slate-200/80 bg-white lg:col-span-5">
          <CardHeader className="pb-2">
            <div className="flex items-center gap-2">
              <ArrowLeftRight className="h-4 w-4 text-slate-400" />
              <CardTitle className="text-base font-semibold">
                Allocations &amp; Transfers ({thisWalletEntries.length})
              </CardTitle>
            </div>
            <CardDescription>
              Bank transfers into/out of this wallet (never counted as
              expenses).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {thisWalletEntries.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No allocation entries yet. Click &ldquo;Transfer / Adjust&rdquo;
                to add funds.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {thisWalletEntries.map((entry) => {
                  const positive =
                    entry.entry_type === "allocation" ||
                    (entry.entry_type === "adjustment" && entry.amount > 0);
                  const label =
                    entry.entry_type === "allocation"
                      ? "Bank → Wallet"
                      : entry.entry_type === "withdrawal"
                        ? "Wallet → Bank"
                        : "Adjustment";
                  return (
                    <li
                      key={entry.id}
                      className="flex items-center justify-between gap-2 py-2.5 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-800">
                          {entry.note || label}
                        </p>
                        <p className="text-xs text-slate-500">
                          {formatDateLabel(entry.date)} · {label}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <span
                          className={cn(
                            "font-semibold tabular-nums",
                            positive ? "text-emerald-600" : "text-amber-700"
                          )}
                        >
                          {positive ? "+" : "-"}
                          {formatINR(Math.abs(entry.amount))}
                        </span>
                        <Button
                          variant="ghost"
                          size="icon-sm"
                          disabled={isPending}
                          onClick={() => handleDeleteEntry(entry.id)}
                          aria-label="Delete transfer entry"
                          className="cursor-pointer text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <WalletFormDialog
        key={editKey}
        open={editOpen}
        onOpenChange={setEditOpen}
        initial={wallet}
        availableBankBalance={summary.bankBalance}
        bankName={primaryBank?.name ?? "Primary Bank"}
      />

      <WalletEntryDialog
        key={entryKey}
        open={entryOpen}
        onOpenChange={setEntryOpen}
        wallet={wallet}
        currentBalance={metrics.totalLifetimeBalance}
        availableBankBalance={summary.bankBalance}
        bankName={primaryBank?.name ?? "Primary Bank"}
        initialEntryType={entryType}
        initialAmount={entryPresetAmt}
        initialNote={entryPresetNote}
      />

      <TransactionFormDialog
        key={txKey}
        open={txOpen}
        onOpenChange={setTxOpen}
        categories={categories}
        wallets={allWallets}
        walletBalances={walletBalances}
        bankName={primaryBank?.name ?? "Primary Bank"}
        historicalTransactions={allTransactions}
        initial={editingTx}
        defaultDate={today}
        defaultSource="wallet"
        defaultWalletId={wallet.id}
        onSubmit={handleTxSubmit}
      />
    </div>
  );
}

function MetricBox({
  label,
  value,
  sub,
  tone = "slate",
}: {
  label: string;
  value: string;
  sub: string;
  tone?: "emerald" | "rose" | "slate";
}) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white p-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p
        className={cn(
          "mt-1 text-xl font-bold tabular-nums",
          tone === "emerald" && "text-emerald-700",
          tone === "rose" && "text-rose-600",
          tone === "slate" && "text-slate-900"
        )}
      >
        {value}
      </p>
      <p className="mt-0.5 text-xs text-slate-500">{sub}</p>
    </div>
  );
}
