"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { createWallet, updateWallet } from "@/app/(app)/wallets/actions";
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
import { CATEGORY_COLORS } from "@/lib/finance/category-icons";
import { walletInputSchema, type WalletInput } from "@/lib/finance/schemas";
import type {
  RolloverPolicy,
  Wallet,
  WalletPeriod,
} from "@/lib/finance/types";
import { formatINR, todayISODate } from "@/lib/format";
import { cn } from "@/lib/utils";

interface WalletFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: Wallet | null;
  availableBankBalance?: number;
  bankName?: string;
}

type FieldErrors = Partial<Record<keyof WalletInput, string>>;

const selectClassName =
  "h-10 w-full rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

export function WalletFormDialog({
  open,
  onOpenChange,
  initial,
  availableBankBalance,
  bankName = "Primary Bank",
}: WalletFormDialogProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [budgetPeriod, setBudgetPeriod] = useState<WalletPeriod>(
    initial?.budget_period ?? "weekly"
  );
  const [periodDays, setPeriodDays] = useState(
    initial?.period_days ? String(initial.period_days) : "14"
  );
  const [periodStartDate, setPeriodStartDate] = useState(
    initial?.period_start_date ?? todayISODate()
  );
  const [spendingLimit, setSpendingLimit] = useState(
    initial ? String(initial.spending_limit) : "500"
  );
  const [targetBalance, setTargetBalance] = useState(
    initial?.target_balance !== null && initial?.target_balance !== undefined
      ? String(initial.target_balance)
      : ""
  );
  const [initialAllocation, setInitialAllocation] = useState(() => {
    if (initial) return "0";
    if (availableBankBalance !== undefined) {
      return String(Math.max(0, Math.min(500, availableBankBalance)));
    }
    return "500";
  });
  const [rolloverPolicy, setRolloverPolicy] = useState<RolloverPolicy>(
    initial?.rollover_policy ?? "carry_full"
  );
  const [rolloverPercent, setRolloverPercent] = useState(
    initial ? String(initial.rollover_percent) : "50"
  );
  const [color, setColor] = useState(initial?.color ?? "#10b981");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const input: WalletInput = {
      name,
      description,
      budgetPeriod,
      periodDays:
        budgetPeriod === "custom"
          ? periodDays.trim() === ""
            ? Number.NaN
            : Number(periodDays)
          : null,
      periodStartDate,
      spendingLimit:
        spendingLimit.trim() === "" ? Number.NaN : Number(spendingLimit),
      targetBalance:
        targetBalance.trim() === "" ? null : Number(targetBalance),
      rolloverPolicy,
      rolloverPercent:
        rolloverPolicy === "carry_partial"
          ? Number(rolloverPercent)
          : rolloverPolicy === "carry_full"
            ? 100
            : 0,
      color,
      initialAllocation:
        !initial && initialAllocation.trim() !== ""
          ? Number(initialAllocation)
          : 0,
    };

    const parsed = walletInputSchema.safeParse(input);
    if (!parsed.success) {
      const next: FieldErrors = {};
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof WalletInput | undefined;
        if (key && !next[key]) next[key] = issue.message;
      }
      setErrors(next);
      return;
    }

    if (
      !initial &&
      availableBankBalance !== undefined &&
      parsed.data.initialAllocation > availableBankBalance
    ) {
      setErrors({
        initialAllocation: `Allocation exceeds available ${bankName} balance (${formatINR(availableBankBalance)}).`,
      });
      return;
    }

    setErrors({});
    startTransition(async () => {
      const res = initial
        ? await updateWallet(initial.id, input)
        : await createWallet(input);
      if (res.ok) {
        toast.success(
          initial
            ? `"${res.data.name}" updated`
            : `Wallet "${res.data.name}" created`
        );
        onOpenChange(false);
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">
            {initial ? "Edit spending wallet" : "Create spending wallet"}
          </DialogTitle>
          <DialogDescription>
            Separate everyday microtransactions into a dedicated budget container
            while keeping recurring bills on your bank account.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="wallet-name">Wallet name</Label>
            <Input
              id="wallet-name"
              placeholder="e.g. Daily Spending, Hostel & Mess, Weekend"
              maxLength={40}
              value={name}
              onChange={(e) => setName(e.target.value)}
              aria-invalid={Boolean(errors.name)}
              className="h-10"
              autoFocus
            />
            {errors.name ? (
              <p className="text-xs text-red-600">{errors.name}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="wallet-desc">
              Purpose{" "}
              <span className="font-normal text-slate-400">(optional)</span>
            </Label>
            <Input
              id="wallet-desc"
              placeholder="e.g. Chai, mess snacks, local auto & Amazon orders"
              maxLength={160}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="h-10"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="wallet-period">Budget cycle</Label>
              <select
                id="wallet-period"
                value={budgetPeriod}
                onChange={(e) => setBudgetPeriod(e.target.value as WalletPeriod)}
                className={selectClassName}
              >
                <option value="weekly">Weekly (7 days)</option>
                <option value="monthly">Monthly</option>
                <option value="custom">Custom days</option>
              </select>
            </div>

            {budgetPeriod === "custom" ? (
              <div className="space-y-1.5">
                <Label htmlFor="wallet-days">Cycle length (days)</Label>
                <Input
                  id="wallet-days"
                  type="number"
                  min={1}
                  max={365}
                  value={periodDays}
                  onChange={(e) => setPeriodDays(e.target.value)}
                  aria-invalid={Boolean(errors.periodDays)}
                  className="h-10"
                />
                {errors.periodDays ? (
                  <p className="text-xs text-red-600">{errors.periodDays}</p>
                ) : null}
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label htmlFor="wallet-start">Cycle anchor date</Label>
                <Input
                  id="wallet-start"
                  type="date"
                  value={periodStartDate}
                  onChange={(e) => setPeriodStartDate(e.target.value)}
                  aria-invalid={Boolean(errors.periodStartDate)}
                  className="h-10"
                />
                {errors.periodStartDate ? (
                  <p className="text-xs text-red-600">
                    {errors.periodStartDate}
                  </p>
                ) : null}
              </div>
            )}
          </div>

          {budgetPeriod === "custom" ? (
            <div className="space-y-1.5">
              <Label htmlFor="wallet-start-custom">Cycle start date</Label>
              <Input
                id="wallet-start-custom"
                type="date"
                value={periodStartDate}
                onChange={(e) => setPeriodStartDate(e.target.value)}
                className="h-10"
              />
            </div>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="wallet-limit">Spending limit (₹)</Label>
              <Input
                id="wallet-limit"
                type="number"
                step="0.01"
                min="1"
                value={spendingLimit}
                onChange={(e) => setSpendingLimit(e.target.value)}
                aria-invalid={Boolean(errors.spendingLimit)}
                className="h-10"
              />
              {errors.spendingLimit ? (
                <p className="text-xs text-red-600">{errors.spendingLimit}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="wallet-target">
                Target balance{" "}
                <span className="font-normal text-slate-400">(optional)</span>
              </Label>
              <Input
                id="wallet-target"
                type="number"
                step="0.01"
                min="0"
                placeholder="e.g. 500"
                value={targetBalance}
                onChange={(e) => setTargetBalance(e.target.value)}
                aria-invalid={Boolean(errors.targetBalance)}
                className="h-10"
              />
              {errors.targetBalance ? (
                <p className="text-xs text-red-600">{errors.targetBalance}</p>
              ) : null}
            </div>
          </div>

          {!initial ? (
            <div className="space-y-1.5 rounded-xl border border-emerald-200 bg-emerald-50/50 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Label htmlFor="wallet-initial-alloc">
                  Initial allocation from {bankName} (₹)
                </Label>
                {availableBankBalance !== undefined ? (
                  <span className="text-xs font-semibold text-emerald-700">
                    Available: {formatINR(availableBankBalance)}
                  </span>
                ) : null}
              </div>
              <Input
                id="wallet-initial-alloc"
                type="number"
                step="0.01"
                min="0"
                value={initialAllocation}
                onChange={(e) => setInitialAllocation(e.target.value)}
                aria-invalid={Boolean(errors.initialAllocation)}
                className="h-10 bg-white"
              />
              <p className="text-xs text-slate-600">
                Internal transfer from {bankName}, never counted as an expense.
                {availableBankBalance !== undefined &&
                initialAllocation.trim() !== "" &&
                Number.isFinite(Number(initialAllocation)) &&
                Number(initialAllocation) >= 0 &&
                Number(initialAllocation) <= availableBankBalance
                  ? ` Remaining bank balance: ${formatINR(Math.round((availableBankBalance - Number(initialAllocation)) * 100) / 100)}.`
                  : " Set to 0 to allocate later."}
              </p>
              {errors.initialAllocation ? (
                <p className="text-xs text-red-600">
                  {errors.initialAllocation}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-2 rounded-xl border border-slate-200 p-3">
            <Label htmlFor="wallet-rollover">End-of-period rollover policy</Label>
            <select
              id="wallet-rollover"
              value={rolloverPolicy}
              onChange={(e) =>
                setRolloverPolicy(e.target.value as RolloverPolicy)
              }
              className={selectClassName}
            >
              <option value="carry_full">
                Carry forward 100% of remaining balance
              </option>
              <option value="carry_partial">
                Carry forward a partial % (hold rest as surplus)
              </option>
              <option value="reset">
                Reset cycle budget (hold unused funds as surplus)
              </option>
            </select>
            {rolloverPolicy === "carry_partial" ? (
              <div className="flex items-center gap-2 pt-1">
                <Label htmlFor="rollover-pct" className="text-xs text-slate-600">
                  Carry forward %
                </Label>
                <Input
                  id="rollover-pct"
                  type="number"
                  min={0}
                  max={100}
                  value={rolloverPercent}
                  onChange={(e) => setRolloverPercent(e.target.value)}
                  className="h-8 w-24"
                />
                <span className="text-xs text-slate-400">
                  Unused portion is preserved, never discarded.
                </span>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Unused funds are never silently discarded — any unrolled balance
                remains tracked and returnable to your bank.
              </p>
            )}
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-500">
              Wallet colour
            </span>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_COLORS.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  aria-label={`Colour ${swatch}`}
                  aria-pressed={color === swatch}
                  className={cn(
                    "h-6 w-6 cursor-pointer rounded-full ring-offset-2 transition",
                    color === swatch ? "ring-2 ring-slate-900" : ""
                  )}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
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
              ) : initial ? (
                "Save wallet"
              ) : (
                "Create wallet"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
