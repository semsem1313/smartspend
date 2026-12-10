"use client";

import { useMemo, useState, useTransition } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Copy,
  Flame,
  Pencil,
  PiggyBank,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import {
  copyPreviousMonthBudgets,
  deleteCategoryBudget,
} from "@/app/(app)/budgets/actions";
import { BudgetAlertsBanner } from "@/components/budgets/budget-alerts-banner";
import { BudgetFormDialog } from "@/components/budgets/budget-form-dialog";
import { CategoryIconBadge } from "@/components/transactions/category-icon-badge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  computeMonthlyBudgetSummary,
  formatMonthLabel,
  shiftMonthISO,
  type CategoryBudgetProgress,
} from "@/lib/finance/budget-engine";
import type {
  Category,
  CategoryBudget,
  Transaction,
} from "@/lib/finance/types";
import { formatINR } from "@/lib/format";
import { cn } from "@/lib/utils";

interface BudgetsManagerProps {
  budgets: CategoryBudget[];
  categories: Category[];
  transactions: Transaction[];
  primaryBankName: string;
  initialToday: string;
}

export function BudgetsManager({
  budgets,
  categories,
  transactions,
  primaryBankName,
  initialToday,
}: BudgetsManagerProps) {
  const currentMonth = initialToday.slice(0, 7);
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogKey, setDialogKey] = useState(0);
  const [editingItem, setEditingItem] = useState<CategoryBudgetProgress | null>(
    null
  );
  const [presetCategoryId, setPresetCategoryId] = useState<string | null>(null);
  const [suggestedAmount, setSuggestedAmount] = useState<number | null>(null);
  const [isPending, startTransition] = useTransition();

  const summary = useMemo(
    () =>
      computeMonthlyBudgetSummary({
        budgets,
        categories,
        transactions,
        month: selectedMonth,
        today: initialToday,
      }),
    [budgets, categories, transactions, selectedMonth, initialToday]
  );

  const prevMonth = shiftMonthISO(selectedMonth, -1);
  const prevMonthLabel = formatMonthLabel(prevMonth);
  const prevMonthBudgetCount = budgets.filter(
    (b) => b.month === prevMonth
  ).length;

  const existingCategoryIds = useMemo(
    () => new Set(summary.items.map((item) => item.categoryId)),
    [summary.items]
  );

  function openCreateDialog(categoryId?: string, spent?: number) {
    setEditingItem(null);
    setPresetCategoryId(categoryId ?? null);
    setSuggestedAmount(
      spent && spent > 0 ? Math.max(500, Math.ceil(spent / 100) * 100) : null
    );
    setDialogKey((k) => k + 1);
    setDialogOpen(true);
  }

  function openEditDialog(item: CategoryBudgetProgress) {
    setEditingItem(item);
    setPresetCategoryId(null);
    setSuggestedAmount(null);
    setDialogKey((k) => k + 1);
    setDialogOpen(true);
  }

  function handleCopyPrevious() {
    startTransition(async () => {
      const result = await copyPreviousMonthBudgets({
        sourceMonth: prevMonth,
        targetMonth: selectedMonth,
      });

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      if (result.data.copiedCount === 0) {
        toast.info(
          `All categories from ${prevMonthLabel} are already budgeted in ${summary.monthLabel}.`
        );
        return;
      }

      toast.success(
        `Copied ${result.data.copiedCount} ${
          result.data.copiedCount === 1 ? "budget" : "budgets"
        } from ${prevMonthLabel}.`
      );
    });
  }

  function handleDelete(item: CategoryBudgetProgress) {
    startTransition(async () => {
      const result = await deleteCategoryBudget(item.budgetId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success(`Removed ${item.categoryName} budget.`);
    });
  }

  const overallBarWidth = Math.min(100, Math.max(0, summary.overallUtilizationPct));

  return (
    <div className="space-y-6">
      {/* Header & Month Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Monthly Budgets
          </h1>
          <p className="text-sm text-slate-500">
            Set category spending caps across {primaryBankName} and Spending
            Wallets with 80%/100% alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg border border-slate-200 bg-white p-0.5 shadow-2xs">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Previous month"
              onClick={() => setSelectedMonth((m) => shiftMonthISO(m, -1))}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="min-w-36 px-2 text-center text-sm font-semibold text-slate-800">
              {summary.monthLabel}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Next month"
              onClick={() => setSelectedMonth((m) => shiftMonthISO(m, 1))}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>

          {selectedMonth !== currentMonth ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setSelectedMonth(currentMonth)}
            >
              This Month
            </Button>
          ) : null}

          {prevMonthBudgetCount > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isPending}
              onClick={handleCopyPrevious}
              className="gap-1.5"
            >
              <Copy className="h-3.5 w-3.5" />
              Copy from {prevMonthLabel.split(" ")[0]}
            </Button>
          ) : null}

          <Button
            type="button"
            size="sm"
            onClick={() => openCreateDialog()}
            className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
          >
            <Plus className="h-4 w-4" />
            Add Budget
          </Button>
        </div>
      </div>

      {/* Threshold Alerts Banner */}
      <BudgetAlertsBanner alerts={summary.alerts} />

      {/* Summary KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-slate-200 bg-white">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Total Budgeted
            </CardDescription>
            <CardTitle className="text-2xl font-bold text-slate-900 tabular-nums">
              {formatINR(summary.totalBudgeted)}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-slate-500">
            Across {summary.items.length}{" "}
            {summary.items.length === 1 ? "category" : "categories"} in{" "}
            {summary.monthLabel}
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Spent vs Budget
            </CardDescription>
            <CardTitle className="text-2xl font-bold text-slate-900 tabular-nums">
              {formatINR(summary.totalSpentInBudgeted)}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 pt-0">
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className={cn(
                  "h-full transition-all",
                  summary.overallUtilizationPct >= 100
                    ? "bg-rose-500"
                    : summary.overallUtilizationPct >= 80
                      ? "bg-amber-500"
                      : "bg-emerald-500"
                )}
                style={{ width: `${overallBarWidth}%` }}
              />
            </div>
            <p className="text-xs text-slate-500">
              {summary.overallUtilizationPct}% of budgeted limits (net of
              refunds)
            </p>
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Remaining Budget
            </CardDescription>
            <CardTitle
              className={cn(
                "text-2xl font-bold tabular-nums",
                summary.totalRemainingInBudgeted >= 0
                  ? "text-emerald-600"
                  : "text-rose-600"
              )}
            >
              {summary.totalRemainingInBudgeted >= 0
                ? formatINR(summary.totalRemainingInBudgeted)
                : `-${formatINR(Math.abs(summary.totalRemainingInBudgeted))}`}
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-0 text-xs text-slate-500">
            {summary.dayStats.isCurrentMonth
              ? `${summary.dayStats.daysRemaining} ${
                  summary.dayStats.daysRemaining === 1 ? "day" : "days"
                } left in ${summary.monthLabel.split(" ")[0]}`
              : `${summary.dayStats.daysInMonth} days in period`}
          </CardContent>
        </Card>

        <Card className="border-slate-200 bg-white">
          <CardHeader className="pb-2">
            <CardDescription className="text-xs font-medium uppercase tracking-wide text-slate-500">
              Threshold Status
            </CardDescription>
            <CardTitle className="text-2xl font-bold text-slate-900">
              {summary.items.length === 0
                ? "No Budgets"
                : summary.exceededCount > 0
                  ? `${summary.exceededCount} Over Limit`
                  : summary.warningCount > 0
                    ? `${summary.warningCount} Near Limit`
                    : "All On Track"}
            </CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-2 pt-0 text-xs">
            <span className="text-emerald-700">
              {summary.healthyCount} healthy
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-amber-700">
              {summary.warningCount} warning
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-rose-700">
              {summary.exceededCount} exceeded
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Category Budget Cards */}
      {summary.items.length === 0 ? (
        <Card className="border-dashed border-slate-300 bg-white">
          <CardHeader className="items-center text-center">
            <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <PiggyBank className="h-6 w-6" />
            </div>
            <CardTitle>No category budgets for {summary.monthLabel}</CardTitle>
            <CardDescription className="max-w-md">
              Set monthly spending caps for food, mess bills, snacks, travel, or
              subscriptions—or copy last month&apos;s plan in one click.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap justify-center gap-2.5 pb-6">
            <Button
              type="button"
              onClick={() => openCreateDialog()}
              className="gap-1.5 bg-emerald-600 text-white hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              Create First Budget
            </Button>
            {prevMonthBudgetCount > 0 ? (
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={handleCopyPrevious}
                className="gap-1.5"
              >
                <Copy className="h-4 w-4" />
                Copy {prevMonthBudgetCount} from {prevMonthLabel}
              </Button>
            ) : null}
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {summary.items.map((item) => {
            const barPct = Math.min(100, Math.max(0, item.utilizationPct));
            const isOver = item.status === "exceeded";
            const isWarn = item.status === "warning";

            return (
              <Card
                key={item.budgetId}
                className={cn(
                  "bg-white transition-shadow hover:shadow-sm",
                  isOver
                    ? "border-rose-200"
                    : isWarn
                      ? "border-amber-200"
                      : "border-slate-200"
                )}
              >
                <CardHeader className="flex flex-row items-start justify-between gap-3 pb-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <CategoryIconBadge
                      icon={item.categoryIcon}
                      color={item.categoryColor}
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle className="truncate text-base font-semibold text-slate-900">
                          {item.categoryName}
                        </CardTitle>
                        <Badge
                          variant="outline"
                          className={cn(
                            "gap-1 text-[11px]",
                            isOver
                              ? "border-rose-200 bg-rose-50 text-rose-700"
                              : isWarn
                                ? "border-amber-200 bg-amber-50 text-amber-700"
                                : "border-emerald-200 bg-emerald-50 text-emerald-700"
                          )}
                        >
                          {isOver ? (
                            <Flame className="h-3 w-3" />
                          ) : isWarn ? (
                            <AlertTriangle className="h-3 w-3" />
                          ) : (
                            <CheckCircle2 className="h-3 w-3" />
                          )}
                          {isOver
                            ? "Over Budget"
                            : isWarn
                              ? "Near Limit"
                              : "On Track"}
                        </Badge>
                      </div>
                      <CardDescription className="mt-0.5 text-xs">
                        Alert at {item.alertThresholdPct}% ·{" "}
                        {item.transactionCount}{" "}
                        {item.transactionCount === 1 ? "expense" : "expenses"}
                        {item.refunds > 0
                          ? ` (${formatINR(item.refunds)} refunded)`
                          : ""}
                      </CardDescription>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Edit ${item.categoryName} budget`}
                      disabled={isPending}
                      onClick={() => openEditDialog(item)}
                    >
                      <Pencil className="h-3.5 w-3.5 text-slate-500" />
                    </Button>
                    <Button
                      type="button"
                      size="icon-sm"
                      variant="ghost"
                      aria-label={`Delete ${item.categoryName} budget`}
                      disabled={isPending}
                      onClick={() => handleDelete(item)}
                    >
                      <Trash2 className="h-3.5 w-3.5 text-slate-400 hover:text-rose-600" />
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3">
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <div>
                      <span className="text-lg font-bold text-slate-900 tabular-nums">
                        {formatINR(item.netSpent)}
                      </span>
                      <span className="ml-1.5 text-xs text-slate-500">
                        of {formatINR(item.limitAmount)}
                      </span>
                    </div>
                    <span
                      className={cn(
                        "text-xs font-semibold tabular-nums",
                        item.remaining >= 0
                          ? "text-emerald-700"
                          : "text-rose-600"
                      )}
                    >
                      {item.remaining >= 0
                        ? `${formatINR(item.remaining)} left`
                        : `${formatINR(Math.abs(item.remaining))} over`}
                    </span>
                  </div>

                  {/* Progress Bar with Threshold Marker */}
                  <div className="relative h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={cn(
                        "h-full rounded-full transition-all",
                        isOver
                          ? "bg-rose-500"
                          : isWarn
                            ? "bg-amber-500"
                            : "bg-emerald-500"
                      )}
                      style={{ width: `${barPct}%` }}
                    />
                    {item.alertThresholdPct < 100 ? (
                      <span
                        title={`Alert threshold: ${item.alertThresholdPct}%`}
                        className="absolute top-0 bottom-0 w-0.5 bg-slate-900/35"
                        style={{ left: `${item.alertThresholdPct}%` }}
                      />
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                    <span>
                      Wallets {formatINR(item.walletNetSpent)} · Bank{" "}
                      {formatINR(item.bankNetSpent)}
                    </span>
                    <span className="font-medium text-slate-700">
                      {item.utilizationPct}% used
                    </span>
                  </div>

                  {item.willExceedAtCurrentPace &&
                  item.projectedMonthEndSpend !== null ? (
                    <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-2.5 py-1.5 text-xs text-amber-800">
                      At current pace, projected month-end spend is{" "}
                      <span className="font-semibold">
                        {formatINR(item.projectedMonthEndSpend)}
                      </span>
                      .
                    </div>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Unbudgeted Spending Discovery */}
      {summary.unbudgetedCategories.length > 0 ? (
        <Card className="border-slate-200 bg-white">
          <CardHeader className="pb-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="text-base font-semibold text-slate-900">
                  Unbudgeted Spending in {summary.monthLabel}
                </CardTitle>
                <CardDescription className="text-xs">
                  {formatINR(summary.totalUnbudgetedSpend)} spent across{" "}
                  {summary.unbudgetedCategories.length}{" "}
                  {summary.unbudgetedCategories.length === 1
                    ? "category"
                    : "categories"}{" "}
                  without a monthly cap yet.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {summary.unbudgetedCategories.map((cat) => (
              <div
                key={cat.categoryId}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <CategoryIconBadge
                    icon={cat.categoryIcon}
                    color={cat.categoryColor}
                    size="sm"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900">
                      {cat.categoryName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {formatINR(cat.netSpent)} spent ({cat.transactionCount})
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 shrink-0 bg-white px-2.5 text-xs"
                  onClick={() => openCreateDialog(cat.categoryId, cat.netSpent)}
                >
                  Set Budget
                </Button>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <BudgetFormDialog
        key={dialogKey}
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        month={selectedMonth}
        categories={categories}
        existingCategoryIds={existingCategoryIds}
        editingItem={editingItem}
        presetCategoryId={presetCategoryId}
        suggestedAmount={suggestedAmount}
      />
    </div>
  );
}
