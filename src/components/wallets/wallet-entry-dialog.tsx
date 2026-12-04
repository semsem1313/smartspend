"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { addWalletEntry } from "@/app/(app)/wallets/actions";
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
import {
  walletEntryInputSchema,
  type WalletEntryInput,
} from "@/lib/finance/schemas";
import type { Wallet, WalletEntryType } from "@/lib/finance/types";
import { formatINR, todayISODate } from "@/lib/format";
import { cn } from "@/lib/utils";

interface WalletEntryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  wallet: Wallet;
  currentBalance: number;
  availableBankBalance?: number;
  bankName?: string;
  initialEntryType?: WalletEntryType;
  initialAmount?: number;
  initialNote?: string;
}

export function WalletEntryDialog({
  open,
  onOpenChange,
  wallet,
  currentBalance,
  availableBankBalance,
  bankName = "Primary Bank",
  initialEntryType = "allocation",
  initialAmount,
  initialNote = "",
}: WalletEntryDialogProps) {
  const [entryType, setEntryType] = useState<WalletEntryType>(initialEntryType);
  const [amount, setAmount] = useState(
    initialAmount !== undefined ? String(initialAmount) : ""
  );
  const [date, setDate] = useState(todayISODate());
  const [note, setNote] = useState(initialNote);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const parsedNum = amount.trim() === "" ? 0 : Number(amount);
  const signedDelta =
    entryType === "allocation"
      ? parsedNum
      : entryType === "withdrawal"
        ? -parsedNum
        : parsedNum;
  const previewBalance = Number.isFinite(signedDelta)
    ? Math.round((currentBalance + signedDelta) * 100) / 100
    : currentBalance;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const input: WalletEntryInput = {
      walletId: wallet.id,
      entryType,
      amount: amount.trim() === "" ? Number.NaN : Number(amount),
      date,
      note,
    };

    const parsed = walletEntryInputSchema.safeParse(input);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check the entry details.");
      return;
    }

    if (
      entryType === "allocation" &&
      availableBankBalance !== undefined &&
      parsed.data.amount > availableBankBalance
    ) {
      setError(
        `Transfer exceeds available ${bankName} balance (${formatINR(availableBankBalance)}).`
      );
      return;
    }

    if (entryType === "withdrawal" && parsed.data.amount > Math.max(0, currentBalance)) {
      setError(
        `Cannot return more than the wallet's balance (${formatINR(Math.max(0, currentBalance))}).`
      );
      return;
    }

    setError(null);
    startTransition(async () => {
      const res = await addWalletEntry(input);
      if (res.ok) {
        const label =
          entryType === "allocation"
            ? "Added to wallet"
            : entryType === "withdrawal"
              ? "Returned to Primary Bank"
              : "Balance adjustment saved";
        toast.success(`${label} (${formatINR(Math.abs(parsed.data.amount))})`);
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
            Transfer / Adjust — {wallet.name}
          </DialogTitle>
          <DialogDescription>
            Allocations move funds from Primary Bank to this wallet and are
            never counted as expenses.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
            {(
              [
                { value: "allocation", label: "Add Money" },
                { value: "withdrawal", label: "To Bank" },
                { value: "adjustment", label: "Adjust" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setEntryType(opt.value)}
                className={cn(
                  "h-9 cursor-pointer rounded-lg text-xs font-semibold transition-colors sm:text-sm",
                  entryType === opt.value
                    ? "bg-white text-slate-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="entry-amount">
              {entryType === "adjustment"
                ? "Adjustment amount (use - to subtract)"
                : "Amount (₹)"}
            </Label>
            <Input
              id="entry-amount"
              type="number"
              step="0.01"
              placeholder={entryType === "adjustment" ? "e.g. 50 or -50" : "500"}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="h-11 text-lg font-semibold"
              autoFocus
            />
            {error ? <p className="text-xs text-red-600">{error}</p> : null}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="entry-date">Date</Label>
              <Input
                id="entry-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="h-10"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="entry-note">
                Note{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </Label>
              <Input
                id="entry-note"
                placeholder="e.g. Weekly MobiKwik top-up"
                maxLength={200}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="h-10"
              />
            </div>
          </div>

          <div className="space-y-1.5 rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-slate-500">Projected wallet balance</span>
              <span className="font-bold text-slate-900 tabular-nums">
                {formatINR(previewBalance)}
              </span>
            </div>
            {entryType === "allocation" && availableBankBalance !== undefined ? (
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span>Available in {bankName}</span>
                <span className="font-semibold text-slate-700 tabular-nums">
                  {formatINR(availableBankBalance)}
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
              disabled={isPending}
              className="h-10 cursor-pointer bg-emerald-600 px-5 text-white hover:bg-emerald-700"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : entryType === "allocation" ? (
                "Add to wallet"
              ) : entryType === "withdrawal" ? (
                "Return to bank"
              ) : (
                "Save adjustment"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
