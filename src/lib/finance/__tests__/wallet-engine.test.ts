import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeConsolidatedSummary,
  computeWalletMetrics,
  getCurrentBudgetCycle,
} from "../wallet-engine.ts";
import { suggestTransactionSource } from "../source-classifier.ts";
import {
  generateBankInsights,
  generateConsolidatedInsights,
  generateWalletInsights,
} from "../insights-engine.ts";
import type { Category, Transaction, Wallet, WalletEntry } from "../types.ts";

function makeWallet(overrides: Partial<Wallet> = {}): Wallet {
  return {
    id: "w-daily",
    name: "Daily Spending",
    description: "Weekly campus pocket wallet",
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

function makeTxn(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: "t-1",
    category_id: null,
    type: "expense",
    amount: 100,
    date: "2026-12-02",
    note: null,
    payment_method: "UPI",
    spending_source: "bank",
    wallet_id: null,
    is_recurring: false,
    recurrence: null,
    created_at: "2026-12-02T10:00:00Z",
    ...overrides,
  };
}

function makeEntry(overrides: Partial<WalletEntry> = {}): WalletEntry {
  return {
    id: "e-1",
    wallet_id: "w-daily",
    entry_type: "allocation",
    amount: 500,
    date: "2026-12-01",
    note: "Weekly transfer from bank",
    created_at: "2026-12-01T09:00:00Z",
    ...overrides,
  };
}

const CATEGORIES: Category[] = [
  { id: "c-snacks", user_id: null, name: "Canteen & Snacks", type: "expense", icon: "coffee", color: "#f59e0b" },
  { id: "c-mess", user_id: null, name: "Food & Mess", type: "expense", icon: "utensils", color: "#f97316" },
  { id: "c-sub", user_id: null, name: "Subscriptions", type: "expense", icon: "tv", color: "#6366f1" },
  { id: "c-income", user_id: null, name: "Pocket Money", type: "income", icon: "wallet", color: "#10b981" },
];

describe("Spending Wallets Core Accounting & Analytics", () => {
  it("tracks bank income, wallet allocation (not expense), microtransactions, and remaining ₹230 balance", () => {
    const wallet = makeWallet();
    const entries: WalletEntry[] = [makeEntry({ amount: 500, date: "2026-12-01" })];
    const transactions: Transaction[] = [
      makeTxn({ id: "t-inc", type: "income", amount: 4000, date: "2026-12-01", spending_source: "bank", category_id: "c-income", note: "Parents allowance" }),
      makeTxn({ id: "t-snack", amount: 40, date: "2026-12-02", spending_source: "wallet", wallet_id: wallet.id, category_id: "c-snacks", note: "Snacks" }),
      makeTxn({ id: "t-mess", amount: 80, date: "2026-12-02", spending_source: "wallet", wallet_id: wallet.id, category_id: "c-mess", note: "Mess expense" }),
      makeTxn({ id: "t-amz", amount: 150, date: "2026-12-02", spending_source: "wallet", wallet_id: wallet.id, note: "Amazon purchase" }),
    ];

    const metrics = computeWalletMetrics(wallet, entries, transactions, "2026-12-02");
    assert.equal(metrics.periodAllocated, 500);
    assert.equal(metrics.periodNetSpent, 270);
    assert.equal(metrics.periodAvailableBalance, 230);
    assert.equal(metrics.utilizationPct, 54);
    assert.equal(metrics.avgDailySpend, 135);

    const summary = computeConsolidatedSummary([wallet], entries, transactions, "2026-12-02");
    assert.equal(summary.consolidatedIncome, 4000);
    // Transfer of ₹500 is NOT an expense; only ₹40+₹80+₹150 = ₹270 is an expense
    assert.equal(summary.consolidatedNetExpenses, 270);
    assert.equal(summary.bankBalance, 3500);
    assert.equal(summary.totalWalletBalance, 230);
    // Accounting identity: bank + wallet == total income - total expenses
    assert.equal(
      summary.bankBalance + summary.totalWalletBalance,
      summary.consolidatedIncome - summary.consolidatedNetExpenses
    );
  });

  it("keeps bank-based recurring payments isolated from wallet balances", () => {
    const wallet = makeWallet();
    const entries = [makeEntry({ amount: 500 })];
    const transactions: Transaction[] = [
      makeTxn({ id: "t-inc", type: "income", amount: 4000, spending_source: "bank" }),
      makeTxn({ id: "t-spotify", amount: 119, spending_source: "bank", category_id: "c-sub", is_recurring: true, recurrence: "monthly", note: "Spotify" }),
      makeTxn({ id: "t-netflix", amount: 499, spending_source: "bank", category_id: "c-sub", is_recurring: true, recurrence: "monthly", note: "Netflix" }),
      makeTxn({ id: "t-chai", amount: 30, spending_source: "wallet", wallet_id: wallet.id, note: "Chai" }),
    ];

    const metrics = computeWalletMetrics(wallet, entries, transactions, "2026-12-02");
    assert.equal(metrics.periodAvailableBalance, 470);
    assert.equal(metrics.periodNetSpent, 30);

    const summary = computeConsolidatedSummary([wallet], entries, transactions, "2026-12-02");
    assert.equal(summary.bankNetExpenses, 618);
    assert.equal(summary.walletNetExpenses, 30);
    assert.equal(summary.consolidatedNetExpenses, 648);
    assert.equal(summary.bankBalance, 4000 - 500 - 618);
    assert.equal(summary.monthlyRecurringBankTotal, 618);
  });

  it("restores wallet balance on refund and updates cleanly on reassignment/edit/delete", () => {
    const wallet = makeWallet();
    const entries = [makeEntry({ amount: 500 })];
    const amazonPurchase = makeTxn({ id: "t-amz", amount: 150, spending_source: "wallet", wallet_id: wallet.id, note: "Amazon purchase" });
    const amazonRefund = makeTxn({ id: "t-ref", type: "refund", amount: 150, spending_source: "wallet", wallet_id: wallet.id, note: "Amazon refund" });

    const withRefund = computeWalletMetrics(wallet, entries, [amazonPurchase, amazonRefund], "2026-12-02");
    assert.equal(withRefund.periodGrossSpent, 150);
    assert.equal(withRefund.periodRefunds, 150);
    assert.equal(withRefund.periodNetSpent, 0);
    assert.equal(withRefund.periodAvailableBalance, 500);

    // Reassigning a transaction from wallet back to bank restores wallet balance
    const reassignedToBank = computeWalletMetrics(
      wallet,
      entries,
      [{ ...amazonPurchase, spending_source: "bank", wallet_id: null }],
      "2026-12-02"
    );
    assert.equal(reassignedToBank.periodAvailableBalance, 500);
  });

  it("handles weekly, monthly, and custom budget cycles accurately", () => {
    const weekly = getCurrentBudgetCycle(makeWallet({ budget_period: "weekly", period_start_date: "2026-12-01" }), "2026-12-09");
    assert.equal(weekly.startDate, "2026-12-08");
    assert.equal(weekly.endDate, "2026-12-14");
    assert.equal(weekly.elapsedDays, 2);
    assert.equal(weekly.remainingDays, 5);

    const monthly = getCurrentBudgetCycle(makeWallet({ budget_period: "monthly" }), "2026-12-15");
    assert.equal(monthly.startDate, "2026-12-01");
    assert.equal(monthly.endDate, "2026-12-31");
    assert.equal(monthly.totalDays, 31);

    const custom = getCurrentBudgetCycle(makeWallet({ budget_period: "custom", period_days: 10, period_start_date: "2026-12-01" }), "2026-12-12");
    assert.equal(custom.startDate, "2026-12-11");
    assert.equal(custom.endDate, "2026-12-20");
    assert.equal(custom.totalDays, 10);
  });

  it("applies rollover policies without silently discarding unused funds", () => {
    const entries: WalletEntry[] = [
      makeEntry({ id: "e-p1", amount: 500, date: "2026-12-01" }),
      makeEntry({ id: "e-p2", amount: 500, date: "2026-12-08" }),
    ];
    const txns: Transaction[] = [
      makeTxn({ id: "t-p1", amount: 300, date: "2026-12-03", spending_source: "wallet", wallet_id: "w-daily" }),
    ];

    // Carry full: ₹200 surplus carries into week 2
    const full = computeWalletMetrics(makeWallet({ rollover_policy: "carry_full" }), entries, txns, "2026-12-09");
    assert.equal(full.startingBalance, 200);
    assert.equal(full.unrolledSurplus, 0);
    assert.equal(full.periodAvailableBalance, 700);
    assert.equal(full.totalLifetimeBalance, 700);

    // Carry partial 50%: ₹100 carries into week 2 budget, ₹100 preserved as unrolledSurplus
    const partial = computeWalletMetrics(makeWallet({ rollover_policy: "carry_partial", rollover_percent: 50 }), entries, txns, "2026-12-09");
    assert.equal(partial.startingBalance, 100);
    assert.equal(partial.unrolledSurplus, 100);
    assert.equal(partial.periodAvailableBalance, 600);
    assert.equal(partial.totalLifetimeBalance, 700);

    // Reset: week 2 starts with ₹500 new allocation, ₹200 preserved in unrolledSurplus (not lost!)
    const reset = computeWalletMetrics(makeWallet({ rollover_policy: "reset" }), entries, txns, "2026-12-09");
    assert.equal(reset.startingBalance, 0);
    assert.equal(reset.unrolledSurplus, 200);
    assert.equal(reset.periodAvailableBalance, 500);
    assert.equal(reset.totalLifetimeBalance, 700);
  });

  it("classifies everyday microtransactions to wallet and recurring bills to bank with explanations", () => {
    const wallet = makeWallet();
    const spotify = suggestTransactionSource({
      type: "expense",
      note: "Spotify Premium",
      amount: 119,
      categoryName: "Subscriptions",
      isRecurring: true,
      historicalTransactions: [],
      activeWallets: [wallet],
    });
    assert.equal(spotify?.source, "bank");
    assert.equal(spotify?.walletId, null);

    const snacks = suggestTransactionSource({
      type: "expense",
      note: "Evening canteen snacks",
      amount: 45,
      categoryName: "Canteen & Snacks",
      isRecurring: false,
      historicalTransactions: [],
      activeWallets: [wallet],
    });
    assert.equal(snacks?.source, "wallet");
    assert.equal(snacks?.walletId, wallet.id);
    assert.ok(snacks?.reason.length);
  });

  it("keeps wallet insights strictly separate from bank recurring insights", () => {
    const wallet = makeWallet({ period_start_date: "2026-12-01", spending_limit: 500 });
    const entries = [makeEntry({ amount: 500, date: "2026-12-01" })];
    const transactions: Transaction[] = [
      makeTxn({ id: "t-inc", type: "income", amount: 4000, date: "2026-12-01", spending_source: "bank" }),
      makeTxn({ id: "t-spot", amount: 150, date: "2026-12-01", spending_source: "bank", category_id: "c-sub", is_recurring: true, recurrence: "monthly", note: "Spotify" }),
      makeTxn({ id: "t-net", amount: 500, date: "2026-12-01", spending_source: "bank", category_id: "c-sub", is_recurring: true, recurrence: "monthly", note: "Netflix" }),
      makeTxn({ id: "t-w1", amount: 360, date: "2026-12-02", spending_source: "wallet", wallet_id: wallet.id, category_id: "c-snacks", note: "Snacks & Chai" }),
    ];

    const walletMetrics = [computeWalletMetrics(wallet, entries, transactions, "2026-12-02")];
    const summary = computeConsolidatedSummary([wallet], entries, transactions, "2026-12-02");

    const walletInsights = generateWalletInsights(walletMetrics, transactions, CATEGORIES, "2026-12-02");
    const bankInsights = generateBankInsights(transactions, CATEGORIES, summary);
    const consolidated = generateConsolidatedInsights(summary, walletMetrics);

    assert.ok(walletInsights.some((i) => i.message.includes("72%")));
    assert.ok(!walletInsights.some((i) => /Spotify|Netflix/i.test(i.message)));

    assert.ok(bankInsights.some((i) => i.message.includes("650")));
    assert.ok(!bankInsights.some((i) => /Snacks & Chai/i.test(i.message)));

    assert.ok(consolidated.some((i) => i.scope === "consolidated"));
  });
});
