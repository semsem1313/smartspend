import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeFinancialReport,
  resolveDateRange,
} from "../reports-engine.ts";
import type {
  BankAccount,
  Category,
  Transaction,
  Wallet,
  WalletEntry,
} from "../types.ts";

function makeBank(overrides: Partial<BankAccount> = {}): BankAccount {
  return {
    id: "bank-1",
    name: "HDFC Savings (GPay)",
    initial_balance: 5000,
    is_primary: true,
    created_at: "2026-10-01T00:00:00Z",
    ...overrides,
  };
}

function makeWallet(overrides: Partial<Wallet> = {}): Wallet {
  return {
    id: "w-daily",
    name: "Daily Spending",
    description: null,
    budget_period: "weekly",
    period_days: null,
    period_start_date: "2026-12-01",
    spending_limit: 500,
    target_balance: 500,
    rollover_policy: "carry_full",
    rollover_percent: 100,
    color: "#10b981",
    archived_at: null,
    created_at: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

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
    id: "cat-subs",
    user_id: null,
    name: "Subscriptions",
    type: "expense",
    icon: "tv",
    color: "#6366f1",
  },
  {
    id: "cat-shop",
    user_id: null,
    name: "Shopping",
    type: "expense",
    icon: "shopping-bag",
    color: "#f59e0b",
  },
  {
    id: "cat-allowance",
    user_id: null,
    name: "Allowance",
    type: "income",
    icon: "wallet",
    color: "#0ea5e9",
  },
];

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

describe("Reports Engine (Phase 3)", () => {
  it("resolves preset and swapped custom date ranges accurately", () => {
    const today = "2026-12-05";
    const txns = [
      makeTxn({ id: "t-old", amount: 100, date: "2026-08-14" }),
      makeTxn({ id: "t-new", amount: 200, date: "2026-12-04" }),
    ];

    const thisMonth = resolveDateRange("this_month", today, txns);
    assert.equal(thisMonth.startDate, "2026-12-01");
    assert.equal(thisMonth.endDate, "2026-12-05");
    assert.equal(thisMonth.dayCount, 5);

    const last30 = resolveDateRange("last_30d", today, txns);
    assert.equal(last30.startDate, "2026-11-06");
    assert.equal(last30.endDate, "2026-12-05");
    assert.equal(last30.dayCount, 30);

    const last3m = resolveDateRange("last_3m", today, txns);
    assert.equal(last3m.startDate, "2026-10-01");
    assert.equal(last3m.endDate, "2026-12-05");

    const thisYear = resolveDateRange("this_year", today, txns);
    assert.equal(thisYear.startDate, "2026-01-01");
    assert.equal(thisYear.endDate, "2026-12-05");

    const allTime = resolveDateRange("all_time", today, txns);
    assert.equal(allTime.startDate, "2026-08-14");
    assert.equal(allTime.endDate, "2026-12-05");

    const swappedCustom = resolveDateRange(
      "custom",
      today,
      txns,
      "2026-11-25",
      "2026-11-10"
    );
    assert.equal(swappedCustom.startDate, "2026-11-10");
    assert.equal(swappedCustom.endDate, "2026-11-25");
    assert.equal(swappedCustom.dayCount, 16);
  });

  it("nets refunds cleanly and excludes initial_balance and wallet_entries from totals", () => {
    const today = "2026-12-05";
    const bank = makeBank({ initial_balance: 5000 });
    const wallet = makeWallet();
    const walletEntries: WalletEntry[] = [
      {
        id: "we-1",
        wallet_id: "w-daily",
        entry_type: "allocation",
        amount: 500,
        date: "2026-12-01",
        note: "Weekly pocket money",
        created_at: "2026-12-01T08:00:00Z",
      },
    ];
    const transactions: Transaction[] = [
      makeTxn({
        id: "t-inc",
        type: "income",
        amount: 4000,
        date: "2026-12-01",
        category_id: "cat-allowance",
        spending_source: "bank",
        wallet_id: null,
        payment_method: "Bank",
      }),
      makeTxn({
        id: "t-snacks",
        amount: 270,
        date: "2026-12-02",
        category_id: "cat-mess",
        spending_source: "wallet",
        wallet_id: "w-daily",
      }),
      makeTxn({
        id: "t-refund",
        type: "refund",
        amount: 50,
        date: "2026-12-03",
        category_id: "cat-mess",
        spending_source: "wallet",
        wallet_id: "w-daily",
      }),
      makeTxn({
        id: "t-spotify",
        amount: 119,
        date: "2026-12-04",
        category_id: "cat-subs",
        spending_source: "bank",
        wallet_id: null,
        payment_method: "Card",
        is_recurring: true,
        recurrence: "monthly",
      }),
    ];

    const report = computeFinancialReport({
      transactions,
      categories: CATEGORIES,
      wallets: [wallet],
      walletEntries,
      primaryBank: bank,
      today,
      preset: "this_month",
      sourceFilter: "all",
    });

    // initial_balance (5000) and wallet allocation (500) must NOT inflate income or expenses
    assert.equal(report.kpis.totalIncome, 4000);
    assert.equal(report.kpis.grossExpenses, 389);
    assert.equal(report.kpis.totalRefunds, 50);
    assert.equal(report.kpis.netExpenses, 339);
    assert.equal(report.kpis.netSavings, 3661);
    assert.equal(report.kpis.walletNetExpenses, 220);
    assert.equal(report.kpis.bankNetExpenses, 119);
    assert.equal(report.kpis.recurringBankExpenses, 119);
    assert.equal(report.kpis.discretionaryExpenses, 220);
  });

  it("filters by source (all, bank, wallet, wallet:<id>) and computes walletAllocatedIn", () => {
    const today = "2026-12-05";
    const wDaily = makeWallet({ id: "w-daily", name: "Daily Spending" });
    const wTravel = makeWallet({ id: "w-travel", name: "Travel" });
    const walletEntries: WalletEntry[] = [
      {
        id: "we-1",
        wallet_id: "w-daily",
        entry_type: "allocation",
        amount: 600,
        date: "2026-12-01",
        note: null,
        created_at: "2026-12-01T08:00:00Z",
      },
      {
        id: "we-2",
        wallet_id: "w-daily",
        entry_type: "withdrawal",
        amount: 100,
        date: "2026-12-02",
        note: null,
        created_at: "2026-12-02T08:00:00Z",
      },
      {
        id: "we-3",
        wallet_id: "w-travel",
        entry_type: "allocation",
        amount: 1000,
        date: "2026-12-02",
        note: null,
        created_at: "2026-12-02T08:00:00Z",
      },
    ];
    const transactions: Transaction[] = [
      makeTxn({
        id: "t-inc",
        type: "income",
        amount: 4000,
        date: "2026-12-01",
        category_id: "cat-allowance",
        spending_source: "bank",
        wallet_id: null,
      }),
      makeTxn({
        id: "t-bank-exp",
        amount: 200,
        date: "2026-12-03",
        category_id: "cat-subs",
        spending_source: "bank",
        wallet_id: null,
        is_recurring: true,
      }),
      makeTxn({
        id: "t-daily-exp",
        amount: 180,
        date: "2026-12-03",
        spending_source: "wallet",
        wallet_id: "w-daily",
      }),
      makeTxn({
        id: "t-travel-exp",
        amount: 350,
        date: "2026-12-04",
        spending_source: "wallet",
        wallet_id: "w-travel",
      }),
    ];

    const bankReport = computeFinancialReport({
      transactions,
      categories: CATEGORIES,
      wallets: [wDaily, wTravel],
      walletEntries,
      primaryBank: makeBank(),
      today,
      preset: "this_month",
      sourceFilter: "bank",
    });
    assert.equal(bankReport.kpis.totalIncome, 4000);
    assert.equal(bankReport.kpis.netExpenses, 200);
    assert.equal(bankReport.kpis.walletNetExpenses, 0);

    const allWalletsReport = computeFinancialReport({
      transactions,
      categories: CATEGORIES,
      wallets: [wDaily, wTravel],
      walletEntries,
      primaryBank: makeBank(),
      today,
      preset: "this_month",
      sourceFilter: "wallet",
    });
    assert.equal(allWalletsReport.kpis.totalIncome, 0);
    assert.equal(allWalletsReport.kpis.walletAllocatedIn, 1500);
    assert.equal(allWalletsReport.kpis.netExpenses, 530);
    assert.equal(allWalletsReport.kpis.netSavings, 970);

    const dailyReport = computeFinancialReport({
      transactions,
      categories: CATEGORIES,
      wallets: [wDaily, wTravel],
      walletEntries,
      primaryBank: makeBank(),
      today,
      preset: "this_month",
      sourceFilter: "wallet:w-daily",
    });
    assert.equal(dailyReport.kpis.walletAllocatedIn, 500);
    assert.equal(dailyReport.kpis.netExpenses, 180);
    assert.equal(dailyReport.kpis.netSavings, 320);
    assert.equal(dailyReport.cashflowSeries[0]?.income, 500);
  });

  it("uses weekly cashflow buckets for <=45d and monthly buckets + cumulative trend for >45d", () => {
    const today = "2026-12-05";
    const transactions: Transaction[] = [
      makeTxn({
        id: "t-oct",
        amount: 300,
        date: "2026-10-15",
        spending_source: "bank",
        wallet_id: null,
      }),
      makeTxn({
        id: "t-nov",
        amount: 500,
        date: "2026-11-12",
        spending_source: "wallet",
        wallet_id: "w-daily",
      }),
      makeTxn({
        id: "t-dec",
        amount: 200,
        date: "2026-12-02",
        spending_source: "wallet",
        wallet_id: "w-daily",
      }),
    ];

    const shortReport = computeFinancialReport({
      transactions,
      categories: CATEGORIES,
      wallets: [makeWallet()],
      walletEntries: [],
      primaryBank: makeBank(),
      today,
      preset: "last_30d",
      sourceFilter: "all",
    });
    assert.equal(shortReport.bucketGranularity, "week");
    assert.equal(shortReport.spendTrend.length, 30);
    assert.equal(
      shortReport.spendTrend[shortReport.spendTrend.length - 1]?.cumulativeSpend,
      700
    );

    const quarterReport = computeFinancialReport({
      transactions,
      categories: CATEGORIES,
      wallets: [makeWallet()],
      walletEntries: [],
      primaryBank: makeBank(),
      today,
      preset: "last_3m",
      sourceFilter: "all",
    });
    assert.equal(quarterReport.bucketGranularity, "month");
    assert.equal(quarterReport.cashflowSeries.length, 3);
    assert.deepEqual(
      quarterReport.cashflowSeries.map((p) => p.expenses),
      [300, 500, 200]
    );
    // 66 days <= 90 so spendTrend stays daily and accumulates 300 + 500 + 200 = 1000
    assert.equal(
      quarterReport.spendTrend[quarterReport.spendTrend.length - 1]
        ?.cumulativeSpend,
      1000
    );
  });

  it("computes previous-period spend comparison delta accurately", () => {
    const today = "2026-12-05";
    // this_month = 2026-12-01..2026-12-05 (5 days)
    // previous window = 2026-11-26..2026-11-30 (5 days)
    const transactions: Transaction[] = [
      makeTxn({ id: "t-prev", amount: 400, date: "2026-11-28" }),
      makeTxn({ id: "t-curr", amount: 500, date: "2026-12-03" }),
    ];

    const report = computeFinancialReport({
      transactions,
      categories: CATEGORIES,
      wallets: [makeWallet()],
      walletEntries: [],
      primaryBank: makeBank(),
      today,
      preset: "this_month",
      sourceFilter: "all",
    });

    assert.equal(report.kpis.previousPeriodNetExpenses, 400);
    assert.equal(report.kpis.netExpenses, 500);
    assert.equal(report.kpis.spendDeltaPct, 25);
  });

  it("builds sorted category, payment method, and top expenses breakdowns", () => {
    const today = "2026-12-05";
    const transactions: Transaction[] = [
      makeTxn({
        id: "t1",
        amount: 800,
        date: "2026-12-01",
        category_id: "cat-shop",
        payment_method: "Card",
        spending_source: "bank",
        wallet_id: null,
        note: "Winter jacket",
      }),
      makeTxn({
        id: "t2",
        amount: 150,
        date: "2026-12-02",
        category_id: "cat-mess",
        payment_method: "UPI",
        spending_source: "wallet",
        wallet_id: "w-daily",
        note: "Lunch",
      }),
      makeTxn({
        id: "t3",
        amount: 50,
        date: "2026-12-04",
        category_id: null,
        payment_method: "Cash",
        spending_source: "wallet",
        wallet_id: "w-daily",
        note: "Chai",
      }),
    ];

    const report = computeFinancialReport({
      transactions,
      categories: CATEGORIES,
      wallets: [makeWallet()],
      walletEntries: [],
      primaryBank: makeBank({ name: "SBI Main" }),
      today,
      preset: "this_month",
      sourceFilter: "all",
    });

    assert.equal(report.categoryBreakdown.length, 3);
    assert.equal(report.categoryBreakdown[0]?.name, "Shopping");
    assert.equal(report.categoryBreakdown[0]?.percentage, 80);
    assert.equal(report.categoryBreakdown[2]?.name, "Uncategorized");

    assert.equal(report.paymentMethodBreakdown.length, 4);
    assert.equal(report.paymentMethodBreakdown[0]?.method, "Card");
    assert.equal(report.paymentMethodBreakdown[0]?.amount, 800);

    assert.equal(report.topExpenses[0]?.id, "t1");
    assert.equal(report.topExpenses[0]?.sourceLabel, "SBI Main");
    assert.equal(report.topExpenses[1]?.sourceLabel, "Daily Spending");
  });
});
