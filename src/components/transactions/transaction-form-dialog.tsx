"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Building2,
  Loader2,
  Repeat,
  Sparkles,
  Undo2,
  Wallet as WalletIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  suggestCategoryLocally,
  type CategorySuggestion,
} from "@/lib/finance/category-classifier";
import {
  transactionInputSchema,
  type TransactionInput,
} from "@/lib/finance/schemas";
import { suggestTransactionSource } from "@/lib/finance/source-classifier";
import {
  PAYMENT_METHODS,
  TRANSACTION_TYPES,
  type Category,
  type PaymentMethod,
  type Recurrence,
  type SpendingSource,
  type Transaction,
  type TransactionType,
  type Wallet,
} from "@/lib/finance/types";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

interface TransactionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
  wallets: Wallet[];
  walletBalances: Record<string, number>;
  bankName?: string;
  historicalTransactions: Transaction[];
  initial: Transaction | null;
  defaultDate: string;
  defaultSource?: SpendingSource;
  defaultWalletId?: string | null;
  onSubmit: (input: TransactionInput) => void;
}

type FieldErrors = Partial<Record<keyof TransactionInput, string>>;

const selectClassName =
  "h-10 w-full rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

export function TransactionFormDialog({
  open,
  onOpenChange,
  categories,
  wallets,
  walletBalances,
  bankName = "Primary Bank",
  historicalTransactions,
  initial,
  defaultDate,
  defaultSource = "bank",
  defaultWalletId = null,
  onSubmit,
}: TransactionFormDialogProps) {
  const activeWallets = useMemo(
    () => wallets.filter((w) => !w.archived_at),
    [wallets]
  );

  const [type, setType] = useState<TransactionType>(initial?.type ?? "expense");
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [categoryId, setCategoryId] = useState<string>(() => {
    if (initial?.category_id) return initial.category_id;
    const catType = (initial?.type ?? "expense") === "income" ? "income" : "expense";
    return categories.find((c) => c.type === catType)?.id ?? "";
  });
  const [date, setDate] = useState(initial?.date ?? defaultDate);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    initial?.payment_method ?? "UPI"
  );
  const [spendingSource, setSpendingSource] = useState<SpendingSource>(
    initial?.spending_source ?? defaultSource
  );
  const [walletId, setWalletId] = useState<string>(
    initial?.wallet_id ??
      defaultWalletId ??
      activeWallets[0]?.id ??
      ""
  );
  const [note, setNote] = useState(initial?.note ?? "");
  const [isRecurring, setIsRecurring] = useState(initial?.is_recurring ?? false);
  const [recurrence, setRecurrence] = useState<Recurrence>(
    initial?.recurrence ?? "monthly"
  );
  const [errors, setErrors] = useState<FieldErrors>({});
  const [aiLoading, setAiLoading] = useState(false);
  const [appliedAi, setAppliedAi] = useState<CategorySuggestion | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<{
    categoryId: string;
    spendingSource: SpendingSource;
    walletId: string;
    isRecurring: boolean;
  } | null>(null);

  const effectiveCatType = type === "income" ? "income" : "expense";
  const categoriesForType = useMemo(
    () => categories.filter((c) => c.type === effectiveCatType),
    [categories, effectiveCatType]
  );

  const selectedCategoryName = useMemo(
    () => categories.find((c) => c.id === categoryId)?.name ?? null,
    [categories, categoryId]
  );

  const suggestion = useMemo(() => {
    const parsedAmt = amount.trim() === "" ? Number.NaN : Number(amount);
    return suggestTransactionSource({
      type,
      note,
      amount: parsedAmt,
      categoryName: selectedCategoryName,
      isRecurring,
      historicalTransactions,
      activeWallets,
    });
  }, [
    type,
    note,
    amount,
    selectedCategoryName,
    isRecurring,
    historicalTransactions,
    activeWallets,
  ]);

  const suggestionDiffers =
    suggestion !== null &&
    (suggestion.source !== spendingSource ||
      (suggestion.source === "wallet" && suggestion.walletId !== walletId));

  const localCatSuggestion = useMemo(() => {
    const parsedAmt = amount.trim() === "" ? Number.NaN : Number(amount);
    return suggestCategoryLocally({
      note,
      amount: parsedAmt,
      type,
      categories,
      historicalTransactions,
      activeWallets,
    });
  }, [note, amount, type, categories, historicalTransactions, activeWallets]);

  async function handleAiAutoFill() {
    const cleanNote = note.trim();
    if (cleanNote.length < 2) return;

    const parsedAmt = amount.trim() === "" ? undefined : Number(amount);
    setAiLoading(true);
    try {
      const res = await fetch("/api/ai/categorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          note: cleanNote,
          amount:
            parsedAmt && Number.isFinite(parsedAmt) && parsedAmt > 0
              ? parsedAmt
              : undefined,
          type,
          paymentMethod,
        }),
      });
      const json = (await res.json()) as {
        suggestion?: CategorySuggestion | null;
        message?: string;
        error?: string;
      };
      if (!res.ok) {
        toast.error(json.error ?? "Could not auto-categorise right now.");
        return;
      }
      if (!json.suggestion) {
        toast.info(
          json.message ?? "No confident category suggestion for this note yet."
        );
        return;
      }

      const next = json.suggestion;
      setUndoSnapshot({ categoryId, spendingSource, walletId, isRecurring });
      setCategoryId(next.categoryId);
      if (type !== "income" && next.spendingSource) {
        setSpendingSource(next.spendingSource);
        if (next.spendingSource === "wallet" && next.walletId) {
          setWalletId(next.walletId);
        }
      }
      if (type === "expense") {
        setIsRecurring(next.isRecurring);
      }
      setAppliedAi(next);
    } catch {
      toast.error("Network error while calling AI categoriser.");
    } finally {
      setAiLoading(false);
    }
  }

  function handleUndoAi() {
    if (!undoSnapshot) return;
    setCategoryId(undoSnapshot.categoryId);
    setSpendingSource(undoSnapshot.spendingSource);
    setWalletId(undoSnapshot.walletId);
    setIsRecurring(undoSnapshot.isRecurring);
    setAppliedAi(null);
    setUndoSnapshot(null);
  }

  function handleTypeChange(next: TransactionType) {
    setType(next);
    const nextCatType = next === "income" ? "income" : "expense";
    const stillValid = categories.some(
      (c) => c.id === categoryId && c.type === nextCatType
    );
    if (!stillValid) {
      setCategoryId(categories.find((c) => c.type === nextCatType)?.id ?? "");
    }
    if (next === "income") {
      setSpendingSource("bank");
    }
  }

  function handleSourceChange(next: SpendingSource) {
    setSpendingSource(next);
    if (next === "wallet" && !walletId && activeWallets[0]) {
      setWalletId(activeWallets[0].id);
    }
  }

  function applySuggestion() {
    if (!suggestion) return;
    setSpendingSource(suggestion.source);
    if (suggestion.source === "wallet" && suggestion.walletId) {
      setWalletId(suggestion.walletId);
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const input: TransactionInput = {
      type,
      amount: amount.trim() === "" ? Number.NaN : Number(amount),
      categoryId: categoryId || null,
      date,
      note,
      paymentMethod,
      spendingSource,
      walletId: spendingSource === "wallet" ? walletId || null : null,
      isRecurring,
      recurrence: isRecurring ? recurrence : null,
    };

    const parsed = transactionInputSchema.safeParse(input);
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof TransactionInput | undefined;
        if (key && !next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }

    setErrors({});
    onSubmit(input);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">
            {initial ? "Edit transaction" : "Add transaction"}
          </DialogTitle>
          <DialogDescription>
            {initial
              ? "Update amount, category, or reassign its spending source."
              : "Assign everyday spends to a wallet or keep recurring bills on your bank account."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div
            className={cn(
              "grid gap-1 rounded-xl bg-slate-100 p-1",
              initial?.type === "income" ? "grid-cols-3" : "grid-cols-2"
            )}
          >
            {(initial?.type === "income"
              ? TRANSACTION_TYPES
              : (["expense", "refund"] as const)
            ).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => handleTypeChange(option)}
                className={cn(
                  "h-9 cursor-pointer rounded-lg text-sm font-semibold capitalize transition-colors",
                  type === option
                    ? option === "expense"
                      ? "bg-white text-rose-600 shadow-sm"
                      : option === "income"
                        ? "bg-white text-emerald-600 shadow-sm"
                        : "bg-white text-sky-600 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                )}
              >
                {option}
              </button>
            ))}
          </div>

          {!initial ? (
            <p className="text-xs text-slate-500">
              Receiving income? Record it under{" "}
              <Link
                href="/bank-wallet"
                className="font-semibold text-emerald-600 hover:underline"
              >
                Bank &amp; Wallet → Add Income
              </Link>
              .
            </p>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="tx-amount">Amount</Label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-base font-semibold text-slate-400">
                ₹
              </span>
              <Input
                id="tx-amount"
                inputMode="decimal"
                type="number"
                step="0.01"
                min="0"
                placeholder="0"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                aria-invalid={Boolean(errors.amount)}
                className="h-11 pl-8 text-lg font-semibold"
                autoFocus
              />
            </div>
            {errors.amount ? (
              <p className="text-xs text-red-600">{errors.amount}</p>
            ) : null}
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
            <Label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Spending Source
            </Label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleSourceChange("bank")}
                className={cn(
                  "flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border px-2 text-xs font-semibold transition-colors sm:text-sm",
                  spendingSource === "bank"
                    ? "border-slate-900 bg-white text-slate-900 shadow-sm"
                    : "border-slate-200 bg-transparent text-slate-600 hover:bg-white"
                )}
              >
                <Building2 className="h-4 w-4 shrink-0" />
                <span className="truncate">{bankName}</span>
              </button>
              <button
                type="button"
                disabled={activeWallets.length === 0 || type === "income"}
                onClick={() => handleSourceChange("wallet")}
                className={cn(
                  "flex h-10 cursor-pointer items-center justify-center gap-2 rounded-lg border px-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm",
                  spendingSource === "wallet"
                    ? "border-emerald-600 bg-emerald-50 text-emerald-700 shadow-sm"
                    : "border-slate-200 bg-transparent text-slate-600 hover:bg-white"
                )}
              >
                <WalletIcon className="h-4 w-4 shrink-0" />
                <span>Spending Wallet</span>
              </button>
            </div>

            {spendingSource === "wallet" ? (
              <div className="space-y-1">
                <select
                  value={walletId}
                  onChange={(e) => setWalletId(e.target.value)}
                  aria-label="Select spending wallet"
                  aria-invalid={Boolean(errors.walletId)}
                  className={cn(selectClassName, "bg-white")}
                >
                  <option value="" disabled>
                    Select a wallet
                  </option>
                  {activeWallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({formatINR(walletBalances[w.id] ?? 0)} avail.)
                    </option>
                  ))}
                </select>
                {errors.walletId ? (
                  <p className="text-xs text-red-600">{errors.walletId}</p>
                ) : null}
              </div>
            ) : activeWallets.length === 0 ? (
              <p className="text-xs text-slate-500">
                No spending wallets yet.{" "}
                <Link
                  href="/bank-wallet"
                  className="font-semibold text-emerald-600 hover:underline"
                >
                  Create one in Bank &amp; Wallet
                </Link>{" "}
                to track daily pocket budgets separately.
              </p>
            ) : null}

            {suggestion ? (
              <div className="flex items-start justify-between gap-2 rounded-lg border border-emerald-200/80 bg-white px-2.5 py-2 text-xs">
                <div className="flex items-start gap-1.5 text-slate-600">
                  <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  <span>{suggestion.reason}</span>
                </div>
                {suggestionDiffers ? (
                  <button
                    type="button"
                    onClick={applySuggestion}
                    className="shrink-0 cursor-pointer rounded-md bg-emerald-600 px-2 py-1 font-semibold text-white hover:bg-emerald-700"
                  >
                    Use {suggestion.source === "wallet" ? "Wallet" : "Bank"}
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="tx-category">Category</Label>
              <select
                id="tx-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                aria-invalid={Boolean(errors.categoryId)}
                className={selectClassName}
              >
                <option value="" disabled>
                  Select a category
                </option>
                {categoriesForType.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
              {errors.categoryId ? (
                <p className="text-xs text-red-600">{errors.categoryId}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tx-date">Date</Label>
              <Input
                id="tx-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                aria-invalid={Boolean(errors.date)}
                className="h-10"
              />
              {errors.date ? (
                <p className="text-xs text-red-600">{errors.date}</p>
              ) : null}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Payment mode</Label>
            <div className="grid grid-cols-4 gap-2">
              {PAYMENT_METHODS.map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => setPaymentMethod(method)}
                  className={cn(
                    "h-9 cursor-pointer rounded-lg border text-sm font-medium transition-colors",
                    paymentMethod === method
                      ? "border-emerald-500 bg-emerald-50 text-emerald-700"
                      : "border-slate-200 text-slate-600 hover:bg-slate-50"
                  )}
                >
                  {method}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="tx-note">
                Note{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </Label>
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={aiLoading || note.trim().length < 2}
                onClick={() => void handleAiAutoFill()}
                className="gap-1 border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100 disabled:opacity-50"
              >
                {aiLoading ? (
                  <Loader2 className="h-3 w-3 animate-spin" />
                ) : (
                  <Sparkles className="h-3 w-3" />
                )}
                {aiLoading ? "Classifying..." : "AI Auto-Fill"}
              </Button>
            </div>
            <Textarea
              id="tx-note"
              rows={2}
              maxLength={200}
              placeholder="e.g. Snacks, Mess bill, Spotify subscription, Amazon refund"
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                if (appliedAi) setAppliedAi(null);
              }}
              aria-invalid={Boolean(errors.note)}
            />
            {errors.note ? (
              <p className="text-xs text-red-600">{errors.note}</p>
            ) : null}

            {appliedAi ? (
              <div className="flex items-start justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50/60 px-2.5 py-2 text-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant="outline"
                      className="border-emerald-300 bg-white text-[10px] font-semibold text-emerald-700"
                    >
                      {appliedAi.engine === "gemini"
                        ? "Gemini AI"
                        : appliedAi.engine === "history"
                          ? "History"
                          : "Smart Rules"}
                    </Badge>
                    <Badge
                      variant="outline"
                      className="text-[10px] capitalize text-slate-600"
                    >
                      {appliedAi.confidence} confidence
                    </Badge>
                    <span className="font-semibold text-slate-800">
                      {appliedAi.categoryName}
                    </span>
                  </div>
                  <p className="text-slate-600">{appliedAi.reason}</p>
                </div>
                {undoSnapshot ? (
                  <button
                    type="button"
                    onClick={handleUndoAi}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 font-medium text-slate-600 hover:bg-slate-50"
                  >
                    <Undo2 className="h-3 w-3" />
                    Undo
                  </button>
                ) : null}
              </div>
            ) : localCatSuggestion &&
              localCatSuggestion.categoryId !== categoryId ? (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs">
                <span className="flex items-center gap-1.5 text-slate-600">
                  <Sparkles className="h-3 w-3 shrink-0 text-emerald-600" />
                  <span>
                    Looks like{" "}
                    <strong className="text-slate-800">
                      {localCatSuggestion.categoryName}
                    </strong>
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setCategoryId(localCatSuggestion.categoryId)}
                  className="shrink-0 cursor-pointer rounded-md bg-emerald-600 px-2 py-0.5 font-semibold text-white hover:bg-emerald-700"
                >
                  Use {localCatSuggestion.categoryName}
                </button>
              </div>
            ) : null}
          </div>

          <div className="rounded-xl border border-slate-200 p-3">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <Repeat className="h-4 w-4 text-slate-400" />
                Recurring transaction
              </span>
              <input
                type="checkbox"
                checked={isRecurring}
                onChange={(e) => setIsRecurring(e.target.checked)}
                className="h-4 w-4 cursor-pointer accent-emerald-600"
              />
            </label>
            {isRecurring ? (
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <span className="text-xs text-slate-500">Repeats</span>
                <select
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value as Recurrence)}
                  className={cn(selectClassName, "h-8 w-auto")}
                  aria-label="Recurrence"
                >
                  <option value="monthly">Monthly</option>
                  <option value="weekly">Weekly</option>
                </select>
                <span className="text-xs text-slate-400">
                  Spotify, Netflix, rent, hostel fees
                </span>
              </div>
            ) : null}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-10 cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="h-10 cursor-pointer bg-emerald-600 px-5 text-white hover:bg-emerald-700"
            >
              {initial ? "Save changes" : "Add transaction"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
