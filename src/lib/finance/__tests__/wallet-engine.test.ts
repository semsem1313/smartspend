import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  computeConsolidatedSummary,
  computeWalletMetrics,
  getCurrentBudgetCycle,
  validateWalletAllocation,
} from "../wallet-engine.ts";
import { suggestTransactionSource } from "../source-classifier.ts";
import {
  generateBankInsights,
  generateConsolidatedInsights,
  generateWalletInsights,
} from "../insights-engine.ts";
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
    initial_balance: 0,
    is_primary: true,
    created_at: "2026-12-01T00:00:00Z",
    ...overrides,
  };
}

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

describe("Bank & Wallet Accounting, Allocations & Insights", () => {
  it("matches the 4-step real-world flow (₹4,000 income -> ₹500 wallet -> ₹270 wallet spends -> ₹119 Spotify bank)", () => {
    const bank = makeBank({ initial_balance: 0 });
    const wallet = makeWallet();
    const entries: WalletEntry[] = [makeEntry({ amount: 500, date: "2026-12-01" })];
    const transactions: Transaction[] = [
      makeTxn({ id: "t-inc", type: "income", amount: 4000, date: "2026-12-01", spending_source: "bank", category_id: "c-income", note: "Parents allowance" }),
      makeTxn({ id: "t-snack", amount: 40, date: "2026-12-02", spending_source: "wallet", wallet_id: wallet.id, category_id: "c-snacks", note: "Snacks" }),
      makeTxn({ id: "t-mess", amount: 80, date: "2026-12-02", spending_source: "wallet", wallet_id: wallet.id, category_id: "c-mess", note: "Mess expense" }),
      makeTxn({ id: "t-amz", amount: 150, date: "2026-12-02", spending_source: "wallet", wallet_id: wallet.id, note: "Amazon purchase" }),
      makeTxn({ id: "t-spot", amount: 119, date: "2026-12-02", spending_source: "bank", category_id: "c-sub", is_recurring: true, recurrence: "monthly", note: "Spotify" }),
    ];

    const metrics = computeWalletMetrics(wallet, entries, transactions, "2026-12-02");
    assert.equal(metrics.periodAllocated, 500);
    assert.equal(metrics.periodNetSpent, 270);
    assert.equal(metrics.periodAvailableBalance, 230);

    const summary = computeConsolidatedSummary([wallet], entries, transactions, "2026-12-02", bank);
    assert.equal(summary.consolidatedIncome, 4000);
    // Transfer of ₹500 is NOT an expense; true expenses = ₹270 + ₹119 = ₹389
    assert.equal(summary.consolidatedNetExpenses, 389);
    assert.equal(summary.bankBalance, 3381);
    assert.equal(summary.totalWalletBalance, 230);
    assert.equal(summary.totalActualFunds, 3611);
    assert.equal(
      summary.bankBalance + summary.totalWalletBalance,
      summary.initialBankBalance + summary.consolidatedIncome - summary.consolidatedNetExpenses
    );
  });

  it("treats bank initial balance as starting funds, NOT monthly income", () => {
    const bank = makeBank({ initial_balance: 2500 });
    const wallet = makeWallet();
    const entries: WalletEntry[] = [makeEntry({ amount: 500 })];

    const summary = computeConsolidatedSummary([wallet], entries, [], "2026-12-02", bank);
    assert.equal(summary.initialBankBalance, 2500);
    assert.equal(summary.consolidatedIncome, 0);
    assert.equal(summary.monthIncome, 0);
    assert.equal(summary.bankBalance, 2000);
    assert.equal(summary.totalWalletBalance, 500);
    assert.equal(summary.totalActualFunds, 2500);
  });

  it("enforces primary bank requirement and rejects allocations exceeding bank balance", () => {
    const noBank = validateWalletAllocation({
      amount: 500,
      availableBankBalance: 0,
      hasPrimaryBank: false,
    });
    assert.equal(noBank.ok, false);

    const exceedsBank = validateWalletAllocation({
      amount: 1200,
      availableBankBalance: 1000,
      hasPrimaryBank: true,
    });
    assert.equal(exceedsBank.ok, false);

    const valid = validateWalletAllocation({
      amount: 500,
      availableBankBalance: 1000,
      hasPrimaryBank: true,
    });
    assert.equal(valid.ok, true);
  });

  it("restores wallet balance on refund and updates cleanly on reassignment", () => {
    const wallet = makeWallet();
    const entries = [makeEntry({ amount: 500 })];
    const amazonPurchase = makeTxn({ id: "t-amz", amount: 150, spending_source: "wallet", wallet_id: wallet.id, note: "Amazon purchase" });
    const amazonRefund = makeTxn({ id: "t-ref", type: "refund", amount: 150, spending_source: "wallet", wallet_id: wallet.id, note: "Amazon refund" });

    const withRefund = computeWalletMetrics(wallet, entries, [amazonPurchase, amazonRefund], "2026-12-02");
    assert.equal(withRefund.periodNetSpent, 0);
    assert.equal(withRefund.periodAvailableBalance, 500);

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

    const monthly = getCurrentBudgetCycle(makeWallet({ budget_period: "monthly" }), "2026-12-15");
    assert.equal(monthly.startDate, "2026-12-01");
    assert.equal(monthly.endDate, "2026-12-31");

    const custom = getCurrentBudgetCycle(makeWallet({ budget_period: "custom", period_days: 10, period_start_date: "2026-12-01" }), "2026-12-12");
    assert.equal(custom.startDate, "2026-12-11");
    assert.equal(custom.endDate, "2026-12-20");
  });

  it("applies rollover policies without silently discarding unused funds", () => {
    const entries: WalletEntry[] = [
      makeEntry({ id: "e-p1", amount: 500, date: "2026-12-01" }),
      makeEntry({ id: "e-p2", amount: 500, date: "2026-12-08" }),
    ];
    const txns: Transaction[] = [
      makeTxn({ id: "t-p1", amount: 300, date: "2026-12-03", spending_source: "wallet", wallet_id: "w-daily" }),
    ];

    const full = computeWalletMetrics(makeWallet({ rollover_policy: "carry_full" }), entries, txns, "2026-12-09");
    assert.equal(full.startingBalance, 200);
    assert.equal(full.unrolledSurplus, 0);
    assert.equal(full.periodAvailableBalance, 700);

    const partial = computeWalletMetrics(makeWallet({ rollover_policy: "carry_partial", rollover_percent: 50 }), entries, txns, "2026-12-09");
    assert.equal(partial.startingBalance, 100);
    assert.equal(partial.unrolledSurplus, 100);
    assert.equal(partial.totalLifetimeBalance, 700);

    const reset = computeWalletMetrics(makeWallet({ rollover_policy: "reset" }), entries, txns, "2026-12-09");
    assert.equal(reset.startingBalance, 0);
    assert.equal(reset.unrolledSurplus, 200);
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
  });

  it("keeps wallet insights strictly separate from bank recurring insights", () => {
    const bank = makeBank();
    const wallet = makeWallet({ period_start_date: "2026-12-01", spending_limit: 500 });
    const entries = [makeEntry({ amount: 500, date: "2026-12-01" })];
    const transactions: Transaction[] = [
      makeTxn({ id: "t-inc", type: "income", amount: 4000, date: "2026-12-01", spending_source: "bank" }),
      makeTxn({ id: "t-spot", amount: 150, date: "2026-12-01", spending_source: "bank", category_id: "c-sub", is_recurring: true, recurrence: "monthly", note: "Spotify" }),
      makeTxn({ id: "t-net", amount: 500, date: "2026-12-01", spending_source: "bank", category_id: "c-sub", is_recurring: true, recurrence: "monthly", note: "Netflix" }),
      makeTxn({ id: "t-w1", amount: 360, date: "2026-12-02", spending_source: "wallet", wallet_id: wallet.id, category_id: "c-snacks", note: "Snacks & Chai" }),
    ];

    const walletMetrics = [computeWalletMetrics(wallet, entries, transactions, "2026-12-02")];
    const summary = computeConsolidatedSummary([wallet], entries, transactions, "2026-12-02", bank);

    const walletInsights = generateWalletInsights(walletMetrics, transactions, CATEGORIES, "2026-12-02");
    const bankInsights = generateBankInsights(transactions, CATEGORIES, summary, bank);
    const consolidated = generateConsolidatedInsights(summary, walletMetrics, bank);

    assert.ok(walletInsights.some((i) => i.message.includes("72%")));
    assert.ok(!walletInsights.some((i) => /Spotify|Netflix/i.test(i.message)));

    assert.ok(bankInsights.some((i) => i.message.includes("650")));
    assert.ok(!bankInsights.some((i) => /Snacks & Chai/i.test(i.message)));

    assert.ok(consolidated.some((i) => i.id === "consolidated-actual-funds"));
  });
});
