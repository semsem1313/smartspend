"use client";

import { useMemo, useState, useTransition, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { upsertCategoryBudget } from "@/app/(app)/budgets/actions";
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
  formatMonthLabel,
  type CategoryBudgetProgress,
} from "@/lib/finance/budget-engine";
import { categoryBudgetInputSchema } from "@/lib/finance/schemas";
import type { Category } from "@/lib/finance/types";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

interface BudgetFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  month: string;
  categories: Category[];
  existingCategoryIds: Set<string>;
  editingItem: CategoryBudgetProgress | null;
  presetCategoryId: string | null;
  suggestedAmount: number | null;
}

const AMOUNT_PRESETS = [500, 1000, 2000, 3000, 5000] as const;
const THRESHOLD_PRESETS = [70, 80, 90] as const;

const selectClassName =
  "h-10 w-full rounded-lg border border-input bg-transparent px-3 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-60";

export function BudgetFormDialog({
  open,
  onOpenChange,
  month,
  categories,
  existingCategoryIds,
  editingItem,
  presetCategoryId,
  suggestedAmount,
}: BudgetFormDialogProps) {
  const expenseCategories = useMemo(
    () => categories.filter((c) => c.type === "expense"),
    [categories]
  );

  const availableCategories = useMemo(() => {
    if (editingItem) return expenseCategories;
    const unbudgeted = expenseCategories.filter(
      (c) => !existingCategoryIds.has(c.id)
    );
    return unbudgeted.length > 0 ? unbudgeted : expenseCategories;
  }, [editingItem, expenseCategories, existingCategoryIds]);

  const defaultCategoryId =
    editingItem?.categoryId ??
    presetCategoryId ??
    availableCategories[0]?.id ??
    "";

  const [categoryId, setCategoryId] = useState(defaultCategoryId);
  const [amount, setAmount] = useState(
    editingItem
      ? String(editingItem.limitAmount)
      : suggestedAmount
        ? String(suggestedAmount)
        : ""
  );
  const [alertThresholdPct, setAlertThresholdPct] = useState(
    editingItem ? String(editingItem.alertThresholdPct) : "80"
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const isEditing = Boolean(editingItem);
  const monthLabel = formatMonthLabel(month);

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);

    const parsed = categoryBudgetInputSchema.safeParse({
      categoryId,
      month,
      amount: Number(amount),
      alertThresholdPct: Number(alertThresholdPct),
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your budget inputs.");
      return;
    }

    startTransition(async () => {
      const result = await upsertCategoryBudget({
        categoryId: parsed.data.categoryId,
        month: parsed.data.month,
        amount: parsed.data.amount,
        alertThresholdPct: parsed.data.alertThresholdPct,
      });

      if (!result.ok) {
        setError(result.error);
        toast.error(result.error);
        return;
      }

      const catName =
        expenseCategories.find((c) => c.id === parsed.data.categoryId)?.name ??
        "Category";
      toast.success(
        `${isEditing ? "Updated" : "Saved"} ${catName} budget for ${monthLabel} (${formatINR(parsed.data.amount)}).`
      );
      onOpenChange(false);
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? "Edit Monthly Budget" : "Set Category Budget"}
          </DialogTitle>
          <DialogDescription>
            {isEditing
              ? `Adjust spending limit and alert threshold for ${editingItem?.categoryName} in ${monthLabel}.`
              : `Cap monthly spending for an expense category in ${monthLabel}.`}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="budget-category">Expense Category</Label>
            <select
              id="budget-category"
              value={categoryId}
              disabled={isEditing || isPending}
              onChange={(e) => setCategoryId(e.target.value)}
              className={selectClassName}
            >
              {availableCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                  {!isEditing && existingCategoryIds.has(cat.id)
                    ? " (already budgeted — will update)"
                    : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="budget-amount">Monthly Limit (₹)</Label>
            <Input
              id="budget-amount"
              type="number"
              inputMode="decimal"
              min="1"
              step="0.01"
              placeholder="e.g. 2500"
              value={amount}
              disabled={isPending}
              onChange={(e) => setAmount(e.target.value)}
              required
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {AMOUNT_PRESETS.map((presetVal) => (
                <button
                  key={presetVal}
                  type="button"
                  disabled={isPending}
                  onClick={() => setAmount(String(presetVal))}
                  className={cn(
                    "rounded-md border px-2 py-0.5 text-xs font-medium transition-colors",
                    Number(amount) === presetVal
                      ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                  )}
                >
                  {formatINR(presetVal)}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="budget-threshold">Warning Alert At (%)</Label>
              <span className="text-xs text-slate-500">
                100% triggers Over Budget alert
              </span>
            </div>
            <Input
              id="budget-threshold"
              type="number"
              min="50"
              max="100"
              step="1"
              value={alertThresholdPct}
              disabled={isPending}
              onChange={(e) => setAlertThresholdPct(e.target.value)}
              required
            />
            <div className="flex flex-wrap gap-1.5 pt-1">
              {THRESHOLD_PRESETS.map((pct) => (
                <button
                  key={pct}
                  type="button"
                  disabled={isPending}
                  onClick={() => setAlertThresholdPct(String(pct))}
                  className={cn(
                    "rounded-md border px-2 py-0.5 text-xs font-medium transition-colors",
                    Number(alertThresholdPct) === pct
                      ? "border-amber-500 bg-amber-50 text-amber-700"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                  )}
                >
                  {pct}% warning
                </button>
              ))}
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={isPending}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isPending || !categoryId}
              className="bg-emerald-600 text-white hover:bg-emerald-700"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : isEditing ? (
                "Save Changes"
              ) : (
                "Save Budget"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
