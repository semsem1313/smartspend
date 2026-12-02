"use client";

import {
  useMemo,
  useOptimistic,
  useState,
  useTransition,
} from "react";
import {
  Building2,
  Pencil,
  Plus,
  Repeat,
  RotateCcw,
  Search,
  Settings2,
  Trash2,
  Wallet as WalletIcon,
  WalletCards,
} from "lucide-react";
import { toast } from "sonner";
import {
  createTransaction,
  deleteTransaction,
  updateTransaction,
} from "@/app/(app)/transactions/actions";
import { CategoryIconBadge } from "@/components/transactions/category-icon-badge";
import { CategoryManagerDialog } from "@/components/transactions/category-manager-dialog";
import { TransactionFormDialog } from "@/components/transactions/transaction-form-dialog";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  transactionInputSchema,
  type TransactionInput,
} from "@/lib/finance/schemas";
import type {
  Category,
  Transaction,
  Wallet,
  WalletEntry,
} from "@/lib/finance/types";
import { computeWalletMetrics } from "@/lib/finance/wallet-engine";
import { formatDateLabel, formatINR, todayISODate } from "@/lib/format";
import { cn } from "@/lib/utils";

type ListItem = Transaction & { pending?: boolean };

type OptimisticAction =
  | { kind: "add"; item: ListItem }
  | { kind: "update"; item: ListItem }
  | { kind: "delete"; id: string };

function sortTransactions(list: ListItem[]): ListItem[] {
  return [...list].sort((a, b) =>
    a.date === b.date
      ? b.created_at.localeCompare(a.created_at)
      : b.date.localeCompare(a.date)
  );
}

function reducer(state: ListItem[], action: OptimisticAction): ListItem[] {
  switch (action.kind) {
    case "add":
      return sortTransactions([action.item, ...state]);
    case "update":
      return sortTransactions(
        state.map((t) => (t.id === action.item.id ? action.item : t))
      );
    case "delete":
      return state.filter((t) => t.id !== action.id);
  }
}

const selectClassName =
  "h-10 rounded-lg border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

interface TransactionsManagerProps {
  initialTransactions: Transaction[];
  categories: Category[];
  wallets: Wallet[];
  walletEntries: WalletEntry[];
}

export function TransactionsManager({
  initialTransactions,
  categories,
  wallets,
  walletEntries,
}: TransactionsManagerProps) {
  const [transactions, applyOptimistic] = useOptimistic(
    initialTransactions as ListItem[],
    reducer
  );
  const [, startTransition] = useTransition();

  const [formOpen, setFormOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [editing, setEditing] = useState<Transaction | null>(null);
  const [defaultDate, setDefaultDate] = useState("");
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ListItem | null>(null);

  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "income" | "expense" | "refund">("all");
  const [sourceFilter, setSourceFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [monthFilter, setMonthFilter] = useState("");

  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories]
  );

  const walletById = useMemo(
    () => new Map(wallets.map((w) => [w.id, w])),
    [wallets]
  );

  const walletBalances = useMemo(() => {
    const today = todayISODate();
    const map: Record<string, number> = {};
    for (const w of wallets) {
      map[w.id] = computeWalletMetrics(w, walletEntries, transactions, today)
        .periodAvailableBalance;
    }
    return map;
  }, [wallets, walletEntries, transactions]);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return transactions.filter((t) => {
      if (typeFilter !== "all" && t.type !== typeFilter) return false;
      if (sourceFilter === "bank" && t.spending_source !== "bank") return false;
      if (sourceFilter === "wallet_all" && t.spending_source !== "wallet")
        return false;
      if (
        sourceFilter.startsWith("wallet:") &&
        t.wallet_id !== sourceFilter.slice(7)
      ) {
        return false;
      }
      if (categoryFilter !== "all" && t.category_id !== categoryFilter) return false;
      if (monthFilter && !t.date.startsWith(monthFilter)) return false;
      if (query) {
        const categoryName = t.category_id
          ? (categoryById.get(t.category_id)?.name ?? "")
          : "";
        const walletName = t.wallet_id
          ? (walletById.get(t.wallet_id)?.name ?? "")
          : "Primary Bank";
        const haystack =
          `${t.note ?? ""} ${categoryName} ${t.payment_method} ${walletName}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [
    transactions,
    typeFilter,
    sourceFilter,
    categoryFilter,
    monthFilter,
    search,
    categoryById,
    walletById,
  ]);

  const totals = useMemo(() => {
    let income = 0;
    let grossExpense = 0;
    let refunds = 0;
    for (const t of filtered) {
      if (t.type === "income") income += t.amount;
      else if (t.type === "refund") refunds += t.amount;
      else grossExpense += t.amount;
    }
    const netExpense = grossExpense - refunds;
    return { income, expense: netExpense, net: income - netExpense };
  }, [filtered]);

  const groups = useMemo(() => {
    const map = new Map<string, ListItem[]>();
    for (const t of filtered) {
      const list = map.get(t.date) ?? [];
      list.push(t);
      map.set(t.date, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const hasFilters =
    search !== "" ||
    typeFilter !== "all" ||
    sourceFilter !== "all" ||
    categoryFilter !== "all" ||
    monthFilter !== "";

  function openCreate() {
    setEditing(null);
    setDefaultDate(todayISODate());
    setFormKey((k) => k + 1);
    setFormOpen(true);
  }

  function openEdit(transaction: Transaction) {
    setEditing(transaction);
    setDefaultDate(transaction.date);
    setFormKey((k) => k + 1);
    setFormOpen(true);
  }

  function handleSubmit(input: TransactionInput) {
    const values = transactionInputSchema.parse(input);
    const editingTarget = editing;

    startTransition(async () => {
      if (editingTarget) {
        applyOptimistic({
          kind: "update",
          item: {
            ...editingTarget,
            type: values.type,
            amount: values.amount,
            category_id: values.categoryId,
            date: values.date,
            note: values.note,
            payment_method: values.paymentMethod,
            spending_source: values.spendingSource,
            wallet_id: values.walletId,
            is_recurring: values.isRecurring,
            recurrence: values.recurrence,
            pending: true,
          },
        });
        const result = await updateTransaction(editingTarget.id, input);
        if (result.ok) toast.success("Transaction updated");
        else toast.error(result.error);
        return;
      }

      applyOptimistic({
        kind: "add",
        item: {
          id: `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`,
          type: values.type,
          amount: values.amount,
          category_id: values.categoryId,
          date: values.date,
          note: values.note,
          payment_method: values.paymentMethod,
          spending_source: values.spendingSource,
          wallet_id: values.walletId,
          is_recurring: values.isRecurring,
          recurrence: values.recurrence,
          created_at: new Date().toISOString(),
          pending: true,
        },
      });
      const result = await createTransaction(input);
      if (result.ok) {
        const label =
          values.type === "income"
            ? "Income"
            : values.type === "refund"
              ? "Refund"
              : "Expense";
        toast.success(`${label} of ${formatINR(values.amount)} added`);
      } else {
        toast.error(result.error);
      }
    });
  }

  function confirmDelete() {
    const target = deleteTarget;
    if (!target) return;
    setDeleteTarget(null);

    startTransition(async () => {
      applyOptimistic({ kind: "delete", id: target.id });
      const result = await deleteTransaction(target.id);
      if (result.ok) toast.success("Transaction deleted");
      else toast.error(result.error);
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          onClick={openCreate}
          className="h-10 cursor-pointer bg-emerald-600 px-4 text-white hover:bg-emerald-700"
        >
          <Plus className="h-4 w-4" />
          Add transaction
        </Button>
        <Button
          variant="outline"
          onClick={() => setCategoriesOpen(true)}
          className="h-10 cursor-pointer border-slate-200 bg-white px-4"
        >
          <Settings2 className="h-4 w-4" />
          Categories
        </Button>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <SummaryTile label="Income" value={formatINR(totals.income)} tone="emerald" />
        <SummaryTile
          label="Net Expenses (after refunds)"
          value={formatINR(totals.expense)}
          tone="rose"
        />
        <SummaryTile
          label="Net Cashflow"
          value={`${totals.net < 0 ? "-" : ""}${formatINR(Math.abs(totals.net))}`}
          tone={totals.net < 0 ? "rose" : "slate"}
        />
      </div>

      <Card className="border-slate-200/80 bg-white">
        <CardContent className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative sm:col-span-2 lg:col-span-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              placeholder="Search notes, wallets..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-10 pl-9"
              aria-label="Search transactions"
            />
          </div>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
            className={selectClassName}
            aria-label="Filter by type"
          >
            <option value="all">All types</option>
            <option value="expense">Expenses</option>
            <option value="income">Income</option>
            <option value="refund">Refunds</option>
          </select>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className={selectClassName}
            aria-label="Filter by spending source"
          >
            <option value="all">All sources</option>
            <option value="bank">Primary Bank</option>
            <option value="wallet_all">All Wallets</option>
            {wallets.map((w) => (
              <option key={w.id} value={`wallet:${w.id}`}>
                Wallet: {w.name}
              </option>
            ))}
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className={selectClassName}
            aria-label="Filter by category"
          >
            <option value="all">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <div className="flex gap-2">
            <Input
              type="month"
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="h-10"
              aria-label="Filter by month"
            />
            {hasFilters ? (
              <Button
                variant="ghost"
                onClick={() => {
                  setSearch("");
                  setTypeFilter("all");
                  setSourceFilter("all");
                  setCategoryFilter("all");
                  setMonthFilter("");
                }}
                className="h-10 cursor-pointer text-slate-500"
              >
                Clear
              </Button>
            ) : null}
          </div>
        </CardContent>
      </Card>

      {transactions.length === 0 ? (
        <Card className="border-dashed border-slate-300 bg-white">
          <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <WalletCards className="h-6 w-6" />
            </span>
            <div>
              <p className="font-semibold text-slate-900">No transactions yet</p>
              <p className="mt-1 max-w-sm text-sm text-slate-500">
                Log your bank income, wallet microtransactions, or recurring
                subscriptions to see source-separated analytics.
              </p>
            </div>
            <Button
              onClick={openCreate}
              className="h-10 cursor-pointer bg-emerald-600 px-4 text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              Log your first transaction
            </Button>
          </CardContent>
        </Card>
      ) : filtered.length === 0 ? (
        <Card className="border-slate-200/80 bg-white">
          <CardContent className="py-10 text-center text-sm text-slate-500">
            No transactions match your filters.
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-5">
          {groups.map(([date, items]) => (
            <section key={date} className="space-y-2">
              <h2 className="px-1 text-xs font-semibold uppercase tracking-wider text-slate-400">
                {formatDateLabel(date)}
              </h2>
              <Card className="gap-0 border-slate-200/80 bg-white py-0">
                <ul className="divide-y divide-slate-100">
                  {items.map((t) => {
                    const category = t.category_id
                      ? categoryById.get(t.category_id)
                      : undefined;
                    const wallet =
                      t.spending_source === "wallet" && t.wallet_id
                        ? walletById.get(t.wallet_id)
                        : undefined;
                    return (
                      <li
                        key={t.id}
                        className={cn(
                          "flex items-center gap-3 px-4 py-3 transition-opacity",
                          t.pending && "opacity-60"
                        )}
                      >
                        <CategoryIconBadge
                          icon={category?.icon}
                          color={category?.color}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="truncate font-medium text-slate-900">
                              {t.note || category?.name || "Uncategorised"}
                            </p>
                            {t.type === "refund" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-700">
                                <RotateCcw className="h-2.5 w-2.5" />
                                Refund
                              </span>
                            ) : null}
                          </div>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500">
                            <span>{category?.name ?? "Uncategorised"}</span>
                            <span aria-hidden>•</span>
                            <span>{t.payment_method}</span>
                            <span aria-hidden>•</span>
                            {t.spending_source === "wallet" ? (
                              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-1.5 py-0.5 font-medium text-emerald-700">
                                <WalletIcon className="h-3 w-3" />
                                {wallet?.name ?? "Wallet"}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">
                                <Building2 className="h-3 w-3" />
                                Bank
                              </span>
                            )}
                            {t.is_recurring ? (
                              <>
                                <span aria-hidden>•</span>
                                <span className="inline-flex items-center gap-1 text-indigo-600">
                                  <Repeat className="h-3 w-3" />
                                  {t.recurrence === "weekly" ? "Weekly" : "Monthly"}
                                </span>
                              </>
                            ) : null}
                            {t.pending ? (
                              <>
                                <span aria-hidden>•</span>
                                <span className="text-slate-400">Saving…</span>
                              </>
                            ) : null}
                          </p>
                        </div>
                        <p
                          className={cn(
                            "shrink-0 text-right font-semibold tabular-nums",
                            t.type === "income"
                              ? "text-emerald-600"
                              : t.type === "refund"
                                ? "text-sky-600"
                                : "text-rose-600"
                          )}
                        >
                          {t.type === "expense" ? "-" : "+"}
                          {formatINR(t.amount)}
                        </p>
                        <div className="flex shrink-0 items-center">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            disabled={t.pending}
                            onClick={() => openEdit(t)}
                            aria-label="Edit transaction"
                            className="cursor-pointer text-slate-400 hover:text-slate-700"
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            disabled={t.pending}
                            onClick={() => setDeleteTarget(t)}
                            aria-label="Delete transaction"
                            className="cursor-pointer text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}

      <button
        type="button"
        onClick={openCreate}
        aria-label="Add transaction"
        className="fixed right-4 bottom-20 z-20 flex h-14 w-14 cursor-pointer items-center justify-center rounded-full bg-emerald-600 text-white shadow-lg shadow-emerald-900/20 transition hover:bg-emerald-700 md:hidden"
      >
        <Plus className="h-6 w-6" />
      </button>

      <TransactionFormDialog
        key={formKey}
        open={formOpen}
        onOpenChange={setFormOpen}
        categories={categories}
        wallets={wallets}
        walletBalances={walletBalances}
        historicalTransactions={transactions}
        initial={editing}
        defaultDate={defaultDate}
        onSubmit={handleSubmit}
      />

      <CategoryManagerDialog
        open={categoriesOpen}
        onOpenChange={setCategoriesOpen}
        categories={categories}
      />

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold">Delete transaction?</DialogTitle>
            <DialogDescription>
              {deleteTarget
                ? `${deleteTarget.note || "This transaction"} · ${formatINR(deleteTarget.amount)} will be permanently removed and any linked balance will recalculate.`
                : null}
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
              onClick={confirmDelete}
              className="cursor-pointer bg-rose-600 text-white hover:bg-rose-700"
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function SummaryTile({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone: "emerald" | "rose" | "slate";
}) {
  return (
    <div className="rounded-xl border border-slate-200/80 bg-white px-4 py-3">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p
        className={cn(
          "mt-0.5 text-xl font-bold tabular-nums",
          tone === "emerald" && "text-emerald-600",
          tone === "rose" && "text-rose-600",
          tone === "slate" && "text-slate-900"
        )}
      >
        {value}
      </p>
    </div>
  );
}
