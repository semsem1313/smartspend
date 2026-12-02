"use client";

import { useMemo, useState, type FormEvent } from "react";
import { Repeat } from "lucide-react";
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
  transactionInputSchema,
  type TransactionInput,
} from "@/lib/finance/schemas";
import {
  PAYMENT_METHODS,
  type Category,
  type PaymentMethod,
  type Recurrence,
  type Transaction,
  type TransactionType,
} from "@/lib/finance/types";
import { cn } from "@/lib/utils";

interface TransactionFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
  initial: Transaction | null;
  defaultDate: string;
  onSubmit: (input: TransactionInput) => void;
}

type FieldErrors = Partial<Record<keyof TransactionInput, string>>;

const selectClassName =
  "h-10 w-full rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

export function TransactionFormDialog({
  open,
  onOpenChange,
  categories,
  initial,
  defaultDate,
  onSubmit,
}: TransactionFormDialogProps) {
  const [type, setType] = useState<TransactionType>(initial?.type ?? "expense");
  const [amount, setAmount] = useState(initial ? String(initial.amount) : "");
  const [categoryId, setCategoryId] = useState<string>(
    initial?.category_id ??
      categories.find((c) => c.type === (initial?.type ?? "expense"))?.id ??
      ""
  );
  const [date, setDate] = useState(initial?.date ?? defaultDate);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(
    initial?.payment_method ?? "UPI"
  );
  const [note, setNote] = useState(initial?.note ?? "");
  const [isRecurring, setIsRecurring] = useState(initial?.is_recurring ?? false);
  const [recurrence, setRecurrence] = useState<Recurrence>(
    initial?.recurrence ?? "monthly"
  );
  const [errors, setErrors] = useState<FieldErrors>({});

  const categoriesForType = useMemo(
    () => categories.filter((c) => c.type === type),
    [categories, type]
  );

  function handleTypeChange(next: TransactionType) {
    setType(next);
    const stillValid = categories.some(
      (c) => c.id === categoryId && c.type === next
    );
    if (!stillValid) {
      setCategoryId(categories.find((c) => c.type === next)?.id ?? "");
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
              ? "Update the details and save — changes appear instantly."
              : "Log an expense or income in a few seconds."}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            {(["expense", "income"] as const).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => handleTypeChange(option)}
                className={cn(
                  "h-9 cursor-pointer rounded-lg text-sm font-semibold capitalize transition-colors",
                  type === option
                    ? option === "expense"
                      ? "bg-white text-rose-600 shadow-sm"
                      : "bg-white text-emerald-600 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                )}
              >
                {option}
              </button>
            ))}
          </div>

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
            <Label htmlFor="tx-note">
              Note <span className="font-normal text-slate-400">(optional)</span>
            </Label>
            <Textarea
              id="tx-note"
              rows={2}
              maxLength={200}
              placeholder="e.g. Zomato biryani, Metro card recharge"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              aria-invalid={Boolean(errors.note)}
            />
            {errors.note ? (
              <p className="text-xs text-red-600">{errors.note}</p>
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
              <div className="mt-3 flex items-center gap-2">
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
                  e.g. mess bill, Wi-Fi, subscriptions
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
