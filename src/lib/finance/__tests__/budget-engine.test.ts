import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeMonthlyBudgetSummary,
  formatMonthLabel,
  getMonthDayStats,
  shiftMonthISO,
} from "../budget-engine.ts";
import type { Category, CategoryBudget, Transaction } from "../types.ts";

const CATEGORIES: Category[] = [
  {
    id: "cat-mess",
    user_id: null,
    name: "Mess & Canteen",
    type: "expense",
    icon: "utensils",
    color: "#10b981",
  },
  {
    id: "cat-travel",
    user_id: null,
    name: "Travel",
    type: "expense",
    icon: "bus",
    color: "#0ea5e9",
  },
  {
    id: "cat-subs",
    user_id: null,
    name: "Subscriptions",
    type: "expense",
    icon: "tv",
    color: "#6366f1",
  },
  {
    id: "cat-snacks",
    user_id: null,
    name: "Snacks & Tea",
    type: "expense",
    icon: "coffee",
    color: "#f59e0b",
  },
  {
    id: "cat-allowance",
    user_id: null,
    name: "Allowance",
    type: "income",
    icon: "wallet",
    color: "#22c55e",
  },
];

function makeBudget(
  overrides: Partial<CategoryBudget> & {
    id: string;
    category_id: string;
    amount: number;
  }
): CategoryBudget {
  return {
    month: "2026-12",
    alert_threshold_pct: 80,
    created_at: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

function makeTxn(
  overrides: Partial<Transaction> & { id: string; amount: number; date: string }
): Transaction {
  return {
    category_id: "cat-mess",
    type: "expense",
    note: null,
    payment_method: "UPI",
    spending_source: "wallet",
    wallet_id: "w-daily",
    is_recurring: false,
    recurrence: null,
    created_at: `${overrides.date}T10:00:00Z`,
    ...overrides,
  };
}

describe("Budget Engine (Phase 4)", () => {
  it("shifts months across year boundaries and formats labels cleanly", () => {
    assert.equal(shiftMonthISO("2026-01", -1), "2025-12");
    assert.equal(shiftMonthISO("2026-12", 1), "2027-01");
    assert.equal(shiftMonthISO("2026-12", -2), "2026-10");
    assert.equal(formatMonthLabel("2026-12"), "December 2026");

    const current = getMonthDayStats("2026-12", "2026-12-10");
    assert.equal(current.isCurrentMonth, true);
    assert.equal(current.daysInMonth, 31);
    assert.equal(current.daysElapsed, 10);
    assert.equal(current.daysRemaining, 21);

    const past = getMonthDayStats("2026-11", "2026-12-10");
    assert.equal(past.isCurrentMonth, false);
    assert.equal(past.daysInMonth, 30);
    assert.equal(past.daysElapsed, 30);
    assert.equal(past.daysRemaining, 0);
  });

  it("classifies healthy, custom warning threshold, and exceeded budgets with ordered alerts", () => {
    const budgets: CategoryBudget[] = [
      makeBudget({
        id: "b-mess",
        category_id: "cat-mess",
        amount: 2000,
        alert_threshold_pct: 80,
      }),
      makeBudget({
        id: "b-travel",
        category_id: "cat-travel",
        amount: 1000,
        alert_threshold_pct: 75,
      }),
      makeBudget({
        id: "b-subs",
        category_id: "cat-subs",
        amount: 500,
        alert_threshold_pct: 80,
      }),
    ];

    const transactions: Transaction[] = [
      makeTxn({
        id: "t-mess",
        category_id: "cat-mess",
        amount: 800,
        date: "2026-12-03",
      }),
      makeTxn({
        id: "t-travel",
        category_id: "cat-travel",
        amount: 760,
        date: "2026-12-04",
      }),
      makeTxn({
        id: "t-subs",
        category_id: "cat-subs",
        amount: 650,
        date: "2026-12-05",
        spending_source: "bank",
        wallet_id: null,
        is_recurring: true,
      }),
    ];

    const summary = computeMonthlyBudgetSummary({
      budgets,
      categories: CATEGORIES,
      transactions,
      month: "2026-12",
      today: "2026-12-10",
    });

    assert.equal(summary.items.length, 3);
    assert.equal(summary.exceededCount, 1);
    assert.equal(summary.warningCount, 1);
    assert.equal(summary.healthyCount, 1);

    // Ordered exceeded -> warning -> healthy
    assert.equal(summary.items[0]?.categoryName, "Subscriptions");
    assert.equal(summary.items[0]?.status, "exceeded");
    assert.equal(summary.items[0]?.remaining, -150);

    assert.equal(summary.items[1]?.categoryName, "Travel");
    assert.equal(summary.items[1]?.status, "warning");
    assert.equal(summary.items[1]?.utilizationPct, 76);

    assert.equal(summary.items[2]?.categoryName, "Mess & Canteen");
    assert.equal(summary.items[2]?.status, "healthy");

    assert.equal(summary.alerts.length, 2);
    assert.equal(summary.alerts[0]?.level, "exceeded");
    assert.equal(summary.alerts[1]?.level, "warning");
  });

  it("nets refunds, ignores income, and tracks Bank vs Wallet spend per category", () => {
    const budgets: CategoryBudget[] = [
      makeBudget({
        id: "b-mess",
        category_id: "cat-mess",
        amount: 1000,
      }),
    ];

    const transactions: Transaction[] = [
      makeTxn({
        id: "t-income",
        type: "income",
        category_id: "cat-allowance",
        amount: 5000,
        date: "2026-12-01",
        spending_source: "bank",
        wallet_id: null,
      }),
      makeTxn({
        id: "t-w1",
        category_id: "cat-mess",
        amount: 600,
        date: "2026-12-02",
        spending_source: "wallet",
        wallet_id: "w-daily",
      }),
      makeTxn({
        id: "t-b1",
        category_id: "cat-mess",
        amount: 400,
        date: "2026-12-03",
        spending_source: "bank",
        wallet_id: null,
      }),
      makeTxn({
        id: "t-ref",
        type: "refund",
        category_id: "cat-mess",
        amount: 150,
        date: "2026-12-04",
        spending_source: "wallet",
        wallet_id: "w-daily",
      }),
    ];

    const summary = computeMonthlyBudgetSummary({
      budgets,
      categories: CATEGORIES,
      transactions,
      month: "2026-12",
      today: "2026-12-10",
    });

    const mess = summary.items[0]!;
    assert.equal(mess.grossSpent, 1000);
    assert.equal(mess.refunds, 150);
    assert.equal(mess.netSpent, 850);
    assert.equal(mess.walletNetSpent, 450);
    assert.equal(mess.bankNetSpent, 400);
    assert.equal(mess.remaining, 150);
    assert.equal(mess.status, "warning");
  });

  it("computes pace projections for current month only and returns null for past/future months", () => {
    const budgets: CategoryBudget[] = [
      makeBudget({
        id: "b-mess",
        category_id: "cat-mess",
        month: "2026-12",
        amount: 2000,
      }),
      makeBudget({
        id: "b-mess-nov",
        category_id: "cat-mess",
        month: "2026-11",
        amount: 2000,
      }),
    ];

    const transactions: Transaction[] = [
      // 1000 spent across 10 days of Dec (31 days) -> projected 3100 > 2000
      makeTxn({
        id: "t-dec",
        category_id: "cat-mess",
        amount: 1000,
        date: "2026-12-08",
      }),
      makeTxn({
        id: "t-nov",
        category_id: "cat-mess",
        amount: 1000,
        date: "2026-11-15",
      }),
    ];

    const dec = computeMonthlyBudgetSummary({
      budgets,
      categories: CATEGORIES,
      transactions,
      month: "2026-12",
      today: "2026-12-10",
    });
    assert.equal(dec.items[0]?.projectedMonthEndSpend, 3100);
    assert.equal(dec.items[0]?.willExceedAtCurrentPace, true);

    const nov = computeMonthlyBudgetSummary({
      budgets,
      categories: CATEGORIES,
      transactions,
      month: "2026-11",
      today: "2026-12-10",
    });
    assert.equal(nov.items[0]?.projectedMonthEndSpend, null);
    assert.equal(nov.items[0]?.willExceedAtCurrentPace, false);
  });

  it("detects unbudgeted expense categories sorted by net spend", () => {
    const budgets: CategoryBudget[] = [
      makeBudget({
        id: "b-mess-dec",
        category_id: "cat-mess",
        month: "2026-12",
        amount: 1500,
      }),
    ];

    const transactions: Transaction[] = [
      makeTxn({
        id: "t-dec-mess",
        category_id: "cat-mess",
        amount: 400,
        date: "2026-12-02",
      }),
      makeTxn({
        id: "t-dec-snacks",
        category_id: "cat-snacks",
        amount: 320,
        date: "2026-12-05",
      }),
      makeTxn({
        id: "t-dec-travel",
        category_id: "cat-travel",
        amount: 600,
        date: "2026-12-06",
      }),
    ];

    const dec = computeMonthlyBudgetSummary({
      budgets,
      categories: CATEGORIES,
      transactions,
      month: "2026-12",
      today: "2026-12-10",
    });

    assert.equal(dec.items.length, 1);
    assert.equal(dec.totalBudgeted, 1500);
    assert.equal(dec.totalSpentInBudgeted, 400);
    assert.equal(dec.totalMonthNetExpenses, 1320);
    assert.equal(dec.unbudgetedCategories.length, 2);
    assert.equal(dec.unbudgetedCategories[0]?.categoryName, "Travel");
    assert.equal(dec.unbudgetedCategories[1]?.categoryName, "Snacks & Tea");
    assert.equal(dec.totalUnbudgetedSpend, 920);
  });

  it("isolates budgets and transactions from other months cleanly", () => {
    const budgets: CategoryBudget[] = [
      makeBudget({
        id: "b-mess-dec",
        category_id: "cat-mess",
        month: "2026-12",
        amount: 1500,
      }),
      makeBudget({
        id: "b-travel-nov",
        category_id: "cat-travel",
        month: "2026-11",
        amount: 900,
      }),
    ];

    const transactions: Transaction[] = [
      makeTxn({
        id: "t-dec-mess",
        category_id: "cat-mess",
        amount: 400,
        date: "2026-12-02",
      }),
      makeTxn({
        id: "t-nov-travel",
        category_id: "cat-travel",
        amount: 850,
        date: "2026-11-20",
      }),
    ];

    const dec = computeMonthlyBudgetSummary({
      budgets,
      categories: CATEGORIES,
      transactions,
      month: "2026-12",
      today: "2026-12-10",
    });
    assert.equal(dec.items.length, 1);
    assert.equal(dec.totalBudgeted, 1500);
    assert.equal(dec.totalMonthNetExpenses, 400);
    assert.equal(dec.unbudgetedCategories.length, 0);

    const nov = computeMonthlyBudgetSummary({
      budgets,
      categories: CATEGORIES,
      transactions,
      month: "2026-11",
      today: "2026-12-10",
    });
    assert.equal(nov.items.length, 1);
    assert.equal(nov.items[0]?.categoryName, "Travel");
    assert.equal(nov.items[0]?.status, "warning");
    assert.equal(nov.totalMonthNetExpenses, 850);
  });
});
