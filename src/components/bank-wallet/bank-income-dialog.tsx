"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import { Loader2, Repeat } from "lucide-react";
import { toast } from "sonner";
import { addBankIncome } from "@/app/(app)/bank-wallet/actions";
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
import { bankIncomeInputSchema } from "@/lib/finance/schemas";
import {
  PAYMENT_METHODS,
  type Category,
  type PaymentMethod,
  type Recurrence,
} from "@/lib/finance/types";
import { formatINR, todayISODate } from "@/lib/format";
import { cn } from "@/lib/utils";

interface BankIncomeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bankName: string;
  categories: Category[];
}

const selectClassName =
  "h-10 w-full rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export function BankIncomeDialog({
  open,
  onOpenChange,
  bankName,
  categories,
}: BankIncomeDialogProps) {
  const incomeCategories = useMemo(
    () => categories.filter((c) => c.type === "income"),
    [categories]
  );

  const [amount, setAmount] = useState("");
  const [categoryId, setCategoryId] = useState(
    incomeCategories[0]?.id ?? ""
  );
  const [date, setDate] = useState(todayISODate());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("UPI");
  const [note, setNote] = useState("");
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrence, setRecurrence] = useState<Recurrence>("monthly");
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsed = bankIncomeInputSchema.safeParse({
      amount: amount.trim() === "" ? Number.NaN : Number(amount),
      categoryId: categoryId || null,
      date,
      paymentMethod,
      note,
      isRecurring,
      recurrence: isRecurring ? recurrence : null,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check income details.");
      return;
    }

    setError(null);
    startTransition(async () => {
      const res = await addBankIncome({
        amount: parsed.data.amount,
        categoryId: parsed.data.categoryId,
        date: parsed.data.date,
        paymentMethod: parsed.data.paymentMethod,
        note: parsed.data.note ?? undefined,
        isRecurring: parsed.data.isRecurring,
        recurrence: parsed.data.recurrence,
      });

      if (res.ok) {
        toast.success(
          `Added ${formatINR(res.data.amount)} income to ${bankName}`
        );
        onOpenChange(false);
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">
            Add Income to {bankName}
          </DialogTitle>
          <DialogDescription>
            Increases your Primary Bank balance and appears in your
            Transactions history as an income entry.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="bank-income-amount">Amount (₹)</Label>
            <div className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-base font-semibold text-slate-400">
                ₹
              </span>
              <Input
                id="bank-income-amount"
                type="number"
                step="0.01"
                min="1"
                placeholder="4000"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                className="h-11 pl-8 text-lg font-semibold"
                autoFocus
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="bank-income-category">Category</Label>
              <select
                id="bank-income-category"
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className={selectClassName}
              >
                <option value="">Uncategorised</option>
                {incomeCategories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bank-income-date">Date</Label>
              <Input
                id="bank-income-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-10"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>Received via</Label>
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
            <Label htmlFor="bank-income-note">
              Source note{" "}
              <span className="font-normal text-slate-400">(optional)</span>
            </Label>
            <Input
              id="bank-income-note"
              placeholder="e.g. Monthly allowance from parents via GPay"
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="h-10"
            />
          </div>

          <div className="rounded-xl border border-slate-200 p-3">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <Repeat className="h-4 w-4 text-slate-400" />
                Recurring income
              </span>
              <input
                type="checkbox"
                checked={isRecurring}
                onChange={(e) => setIsRecurring(e.target.checked)}
                className="h-4 w-4 cursor-pointer accent-emerald-600"
              />
            </label>
            {isRecurring ? (
              <div className="mt-2.5 flex items-center gap-2">
                <span className="text-xs text-slate-500">Repeats</span>
                <select
                  value={recurrence}
                  onChange={(e) => setRecurrence(e.target.value as Recurrence)}
                  className={cn(selectClassName, "h-8 w-auto")}
                  aria-label="Income recurrence"
                >
                  <option value="monthly">Monthly</option>
                  <option value="weekly">Weekly</option>
                </select>
              </div>
            ) : null}
          </div>

          {error ? <p className="text-xs text-red-600">{error}</p> : null}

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
              disabled={isPending}
              className="h-10 cursor-pointer bg-emerald-600 px-5 text-white hover:bg-emerald-700"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Adding...
                </>
              ) : (
                "Add income"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
