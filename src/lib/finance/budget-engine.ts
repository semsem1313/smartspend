import { formatINR } from "../format.ts";
import type { Category, CategoryBudget, Transaction } from "./types.ts";
import { round2 } from "./wallet-engine.ts";

export type BudgetAlertLevel = "healthy" | "warning" | "exceeded";

export interface CategoryBudgetProgress {
  budgetId: string;
  categoryId: string;
  categoryName: string;
  categoryColor: string;
  categoryIcon: string;
  month: string;
  limitAmount: number;
  alertThresholdPct: number;
  grossSpent: number;
  refunds: number;
  netSpent: number;
  bankNetSpent: number;
  walletNetSpent: number;
  remaining: number;
  utilizationPct: number;
  status: BudgetAlertLevel;
  transactionCount: number;
  projectedMonthEndSpend: number | null;
  willExceedAtCurrentPace: boolean;
}

export interface UnbudgetedCategorySpend {
  categoryId: string;
  categoryName: string;
  categoryColor: string;
  categoryIcon: string;
  netSpent: number;
  bankNetSpent: number;
  walletNetSpent: number;
  transactionCount: number;
}

export interface BudgetAlertItem {
  budgetId: string;
  categoryId: string;
  categoryName: string;
  categoryColor: string;
  categoryIcon: string;
  level: "warning" | "exceeded";
  utilizationPct: number;
  netSpent: number;
  limitAmount: number;
  remaining: number;
  message: string;
}

export interface MonthDayStats {
  isCurrentMonth: boolean;
  daysInMonth: number;
  daysElapsed: number;
  daysRemaining: number;
}

export interface MonthlyBudgetSummary {
  month: string;
  monthLabel: string;
  dayStats: MonthDayStats;
  items: CategoryBudgetProgress[];
  alerts: BudgetAlertItem[];
  unbudgetedCategories: UnbudgetedCategorySpend[];
  totalBudgeted: number;
  totalSpentInBudgeted: number;
  totalRemainingInBudgeted: number;
  overallUtilizationPct: number;
  totalMonthNetExpenses: number;
  totalUnbudgetedSpend: number;
  healthyCount: number;
  warningCount: number;
  exceededCount: number;
}

export interface ComputeMonthlyBudgetSummaryInput {
  budgets: CategoryBudget[];
  categories: Category[];
  transactions: Transaction[];
  month: string;
  today: string;
}

const MONTH_LABEL_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function shiftMonthISO(month: string, deltaMonths: number): string {
  const [year, m] = month.split("-").map(Number);
  return new Date(Date.UTC(year, m - 1 + deltaMonths, 1))
    .toISOString()
    .slice(0, 7);
}

export function formatMonthLabel(month: string): string {
  const [year, m] = month.split("-").map(Number);
  return MONTH_LABEL_FORMATTER.format(new Date(Date.UTC(year, m - 1, 1)));
}

export function getMonthDayStats(month: string, today: string): MonthDayStats {
  const [year, m] = month.split("-").map(Number);
  const daysInMonth = new Date(Date.UTC(year, m, 0)).getUTCDate();
  const todayMonth = today.slice(0, 7);

  if (month < todayMonth) {
    return {
      isCurrentMonth: false,
      daysInMonth,
      daysElapsed: daysInMonth,
      daysRemaining: 0,
    };
  }

  if (month > todayMonth) {
    return {
      isCurrentMonth: false,
      daysInMonth,
      daysElapsed: 0,
      daysRemaining: daysInMonth,
    };
  }

  const todayDay = Number(today.slice(8, 10));
  const daysElapsed = Math.min(daysInMonth, Math.max(1, todayDay));
  return {
    isCurrentMonth: true,
    daysInMonth,
    daysElapsed,
    daysRemaining: Math.max(0, daysInMonth - daysElapsed),
  };
}

interface CategoryAccumulator {
  grossSpent: number;
  refunds: number;
  bankGross: number;
  bankRefunds: number;
  walletGross: number;
  walletRefunds: number;
  transactionCount: number;
}

function emptyAccumulator(): CategoryAccumulator {
  return {
    grossSpent: 0,
    refunds: 0,
    bankGross: 0,
    bankRefunds: 0,
    walletGross: 0,
    walletRefunds: 0,
    transactionCount: 0,
  };
}

const STATUS_PRIORITY: Record<BudgetAlertLevel, number> = {
  exceeded: 0,
  warning: 1,
  healthy: 2,
};

export function computeMonthlyBudgetSummary(
  input: ComputeMonthlyBudgetSummaryInput
): MonthlyBudgetSummary {
  const { budgets, categories, transactions, month, today } = input;
  const dayStats = getMonthDayStats(month, today);

  const categoryMap = new Map<string, Category>();
  for (const cat of categories) {
    categoryMap.set(cat.id, cat);
  }

  const categoryStats = new Map<string, CategoryAccumulator>();
  let totalMonthGross = 0;
  let totalMonthRefunds = 0;

  for (const tx of transactions) {
    if (tx.date.slice(0, 7) !== month) continue;
    if (tx.type !== "expense" && tx.type !== "refund") continue;

    if (tx.type === "expense") {
      totalMonthGross += tx.amount;
    } else {
      totalMonthRefunds += tx.amount;
    }

    if (!tx.category_id) continue;
    let acc = categoryStats.get(tx.category_id);
    if (!acc) {
      acc = emptyAccumulator();
      categoryStats.set(tx.category_id, acc);
    }

    if (tx.type === "expense") {
      acc.grossSpent += tx.amount;
      acc.transactionCount += 1;
      if (tx.spending_source === "wallet") acc.walletGross += tx.amount;
      else acc.bankGross += tx.amount;
    } else {
      acc.refunds += tx.amount;
      if (tx.spending_source === "wallet") acc.walletRefunds += tx.amount;
      else acc.bankRefunds += tx.amount;
    }
  }

  const monthBudgets = budgets.filter((b) => b.month === month);
  const budgetedCategoryIds = new Set<string>();
  const items: CategoryBudgetProgress[] = [];

  for (const budget of monthBudgets) {
    budgetedCategoryIds.add(budget.category_id);
    const cat = categoryMap.get(budget.category_id);
    const acc = categoryStats.get(budget.category_id) ?? emptyAccumulator();

    const grossSpent = round2(acc.grossSpent);
    const refunds = round2(acc.refunds);
    const netSpent = Math.max(0, round2(grossSpent - refunds));
    const bankNetSpent = Math.max(0, round2(acc.bankGross - acc.bankRefunds));
    const walletNetSpent = Math.max(
      0,
      round2(acc.walletGross - acc.walletRefunds)
    );
    const limitAmount = round2(budget.amount);
    const remaining = round2(limitAmount - netSpent);
    const utilizationPct =
      limitAmount > 0 ? round2((netSpent / limitAmount) * 100) : 0;

    const status: BudgetAlertLevel =
      netSpent >= limitAmount
        ? "exceeded"
        : utilizationPct >= budget.alert_threshold_pct
          ? "warning"
          : "healthy";

    const projectedMonthEndSpend =
      dayStats.isCurrentMonth && dayStats.daysElapsed > 0 && netSpent > 0
        ? round2((netSpent / dayStats.daysElapsed) * dayStats.daysInMonth)
        : null;

    const willExceedAtCurrentPace =
      projectedMonthEndSpend !== null &&
      projectedMonthEndSpend > limitAmount &&
      status !== "exceeded";

    items.push({
      budgetId: budget.id,
      categoryId: budget.category_id,
      categoryName: cat?.name ?? "Category",
      categoryColor: cat?.color ?? "#10b981",
      categoryIcon: cat?.icon ?? "tag",
      month,
      limitAmount,
      alertThresholdPct: budget.alert_threshold_pct,
      grossSpent,
      refunds,
      netSpent,
      bankNetSpent,
      walletNetSpent,
      remaining,
      utilizationPct,
      status,
      transactionCount: acc.transactionCount,
      projectedMonthEndSpend,
      willExceedAtCurrentPace,
    });
  }

  items.sort((a, b) => {
    const priorityDiff = STATUS_PRIORITY[a.status] - STATUS_PRIORITY[b.status];
    if (priorityDiff !== 0) return priorityDiff;
    if (b.utilizationPct !== a.utilizationPct) {
      return b.utilizationPct - a.utilizationPct;
    }
    return a.categoryName.localeCompare(b.categoryName);
  });

  const alerts: BudgetAlertItem[] = [];
  for (const item of items) {
    if (item.status === "healthy") continue;
    const overBy = round2(item.netSpent - item.limitAmount);
    const message =
      item.status === "exceeded"
        ? overBy > 0
          ? `Exceeded ${item.categoryName} budget by ${formatINR(overBy)} (${item.utilizationPct}% of ${formatINR(item.limitAmount)} used).`
          : `Reached 100% of your ${formatINR(item.limitAmount)} ${item.categoryName} budget.`
        : `Used ${item.utilizationPct}% of your ${item.categoryName} budget (${formatINR(item.netSpent)} of ${formatINR(item.limitAmount)}; ${formatINR(item.remaining)} left).`;

    alerts.push({
      budgetId: item.budgetId,
      categoryId: item.categoryId,
      categoryName: item.categoryName,
      categoryColor: item.categoryColor,
      categoryIcon: item.categoryIcon,
      level: item.status,
      utilizationPct: item.utilizationPct,
      netSpent: item.netSpent,
      limitAmount: item.limitAmount,
      remaining: item.remaining,
      message,
    });
  }

  const unbudgetedCategories: UnbudgetedCategorySpend[] = [];
  for (const [categoryId, acc] of categoryStats.entries()) {
    if (budgetedCategoryIds.has(categoryId)) continue;
    const cat = categoryMap.get(categoryId);
    if (!cat || cat.type !== "expense") continue;
    const netSpent = Math.max(0, round2(acc.grossSpent - acc.refunds));
    if (netSpent <= 0) continue;

    unbudgetedCategories.push({
      categoryId,
      categoryName: cat.name,
      categoryColor: cat.color,
      categoryIcon: cat.icon,
      netSpent,
      bankNetSpent: Math.max(0, round2(acc.bankGross - acc.bankRefunds)),
      walletNetSpent: Math.max(0, round2(acc.walletGross - acc.walletRefunds)),
      transactionCount: acc.transactionCount,
    });
  }
  unbudgetedCategories.sort((a, b) => b.netSpent - a.netSpent);

  const totalBudgeted = round2(items.reduce((sum, i) => sum + i.limitAmount, 0));
  const totalSpentInBudgeted = round2(
    items.reduce((sum, i) => sum + i.netSpent, 0)
  );
  const totalRemainingInBudgeted = round2(totalBudgeted - totalSpentInBudgeted);
  const overallUtilizationPct =
    totalBudgeted > 0
      ? round2((totalSpentInBudgeted / totalBudgeted) * 100)
      : 0;
  const totalMonthNetExpenses = Math.max(
    0,
    round2(totalMonthGross - totalMonthRefunds)
  );
  const totalUnbudgetedSpend = round2(
    unbudgetedCategories.reduce((sum, u) => sum + u.netSpent, 0)
  );

  let healthyCount = 0;
  let warningCount = 0;
  let exceededCount = 0;
  for (const item of items) {
    if (item.status === "exceeded") exceededCount += 1;
    else if (item.status === "warning") warningCount += 1;
    else healthyCount += 1;
  }

  return {
    month,
    monthLabel: formatMonthLabel(month),
    dayStats,
    items,
    alerts,
    unbudgetedCategories,
    totalBudgeted,
    totalSpentInBudgeted,
    totalRemainingInBudgeted,
    overallUtilizationPct,
    totalMonthNetExpenses,
    totalUnbudgetedSpend,
    healthyCount,
    warningCount,
    exceededCount,
  };
}
