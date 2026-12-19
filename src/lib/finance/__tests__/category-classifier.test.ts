import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  parseAndValidateAiCategorization,
  suggestCategoryLocally,
} from "../category-classifier.ts";
import type { Category, Transaction, Wallet } from "../types.ts";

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
    id: "cat-snacks",
    user_id: null,
    name: "Snacks & Tea",
    type: "expense",
    icon: "coffee",
    color: "#f59e0b",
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
    id: "cat-academics",
    user_id: null,
    name: "Academics",
    type: "expense",
    icon: "book-open",
    color: "#8b5cf6",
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
    id: "cat-allowance",
    user_id: null,
    name: "Allowance",
    type: "income",
    icon: "wallet",
    color: "#22c55e",
  },
  {
    id: "cat-stipend",
    user_id: null,
    name: "Stipend",
    type: "income",
    icon: "briefcase",
    color: "#0ea5e9",
  },
];

const WALLETS: Wallet[] = [
  {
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
  },
];

function makeTxn(
  overrides: Partial<Transaction> & { id: string; note: string }
): Transaction {
  return {
    category_id: "cat-mess",
    type: "expense",
    amount: 100,
    date: "2026-12-01",
    payment_method: "UPI",
    spending_source: "wallet",
    wallet_id: "w-daily",
    is_recurring: false,
    recurrence: null,
    created_at: "2026-12-01T10:00:00Z",
    ...overrides,
  };
}

describe("Category Classifier & Gemini Validator (Phase 5)", () => {
  it("prioritizes matching historical merchant transactions with high confidence", () => {
    const history = [
      makeTxn({
        id: "t-hist",
        note: "Raju Bhaiya Chai",
        category_id: "cat-snacks",
        spending_source: "wallet",
        wallet_id: "w-daily",
      }),
    ];

    const suggestion = suggestCategoryLocally({
      note: "raju bhaiya chai",
      amount: 30,
      type: "expense",
      categories: CATEGORIES,
      historicalTransactions: history,
      activeWallets: WALLETS,
    });

    assert.ok(suggestion);
    assert.equal(suggestion.engine, "history");
    assert.equal(suggestion.confidence, "high");
    assert.equal(suggestion.categoryId, "cat-snacks");
    assert.equal(suggestion.spendingSource, "wallet");
    assert.equal(suggestion.walletId, "w-daily");
  });

  it("matches Indian student expense keywords and marks recurring subscriptions to bank", () => {
    const mess = suggestCategoryLocally({
      note: "College mess lunch",
      amount: 80,
      type: "expense",
      categories: CATEGORIES,
      historicalTransactions: [],
      activeWallets: WALLETS,
    });
    assert.equal(mess?.categoryId, "cat-mess");
    assert.equal(mess?.spendingSource, "wallet");
    assert.equal(mess?.isRecurring, false);

    const rapido = suggestCategoryLocally({
      note: "Rapido bike to metro",
      amount: 65,
      type: "expense",
      categories: CATEGORIES,
      historicalTransactions: [],
      activeWallets: WALLETS,
    });
    assert.equal(rapido?.categoryId, "cat-travel");

    const xerox = suggestCategoryLocally({
      note: "Xerox notes printing",
      amount: 45,
      type: "expense",
      categories: CATEGORIES,
      historicalTransactions: [],
      activeWallets: WALLETS,
    });
    assert.equal(xerox?.categoryId, "cat-academics");

    const spotify = suggestCategoryLocally({
      note: "Spotify student plan",
      amount: 59,
      type: "expense",
      categories: CATEGORIES,
      historicalTransactions: [],
      activeWallets: WALLETS,
    });
    assert.equal(spotify?.categoryId, "cat-subs");
    assert.equal(spotify?.spendingSource, "bank");
    assert.equal(spotify?.walletId, null);
    assert.equal(spotify?.isRecurring, true);
  });

  it("isolates income and expense categories strictly by transaction type", () => {
    const incomeSug = suggestCategoryLocally({
      note: "Monthly allowance from parents",
      amount: 4000,
      type: "income",
      categories: CATEGORIES,
      historicalTransactions: [],
      activeWallets: WALLETS,
    });
    assert.equal(incomeSug?.categoryId, "cat-allowance");
    assert.equal(incomeSug?.spendingSource, "bank");
    assert.equal(incomeSug?.walletId, null);

    // An expense mentioning "allowance" must never return an income category
    const expenseMismatch = suggestCategoryLocally({
      note: "Allowance test",
      amount: 200,
      type: "expense",
      categories: CATEGORIES,
      historicalTransactions: [],
      activeWallets: WALLETS,
    });
    assert.equal(expenseMismatch, null);
  });

  it("categorises refunds using matching expense category and wallet source", () => {
    const history = [
      makeTxn({
        id: "t-orig",
        note: "Swiggy order",
        category_id: "cat-mess",
        spending_source: "wallet",
        wallet_id: "w-daily",
      }),
    ];

    const refundSug = suggestCategoryLocally({
      note: "Swiggy order refund",
      amount: 120,
      type: "refund",
      categories: CATEGORIES,
      historicalTransactions: history,
      activeWallets: WALLETS,
    });

    assert.ok(refundSug);
    assert.equal(refundSug.categoryId, "cat-mess");
    assert.equal(refundSug.spendingSource, "wallet");
    assert.equal(refundSug.walletId, "w-daily");
    assert.equal(refundSug.isRecurring, false);
  });

  it("validates Gemini JSON output, rejects invalid/wrong-type categories, and sanitizes wallet IDs", () => {
    const valid = parseAndValidateAiCategorization(
      `\`\`\`json\n{"categoryId":"cat-snacks","spendingSource":"wallet","walletId":"bad-wallet-id","isRecurring":false,"confidence":"high","reason":"Late-night chai."}\n\`\`\``,
      { categories: CATEGORIES, activeWallets: WALLETS, type: "expense" }
    );
    assert.ok(valid);
    assert.equal(valid.engine, "gemini");
    assert.equal(valid.categoryId, "cat-snacks");
    assert.equal(valid.spendingSource, "wallet");
    // Unknown wallet ID falls back cleanly to active Daily Spending wallet
    assert.equal(valid.walletId, "w-daily");

    const wrongType = parseAndValidateAiCategorization(
      JSON.stringify({
        categoryId: "cat-allowance",
        spendingSource: "bank",
        walletId: null,
        isRecurring: false,
        confidence: "high",
        reason: "Wrong type test",
      }),
      { categories: CATEGORIES, activeWallets: WALLETS, type: "expense" }
    );
    assert.equal(wrongType, null);

    const unknownCat = parseAndValidateAiCategorization(
      JSON.stringify({
        categoryId: "cat-does-not-exist",
        spendingSource: "bank",
        isRecurring: false,
        confidence: "low",
        reason: "Unknown",
      }),
      { categories: CATEGORIES, activeWallets: WALLETS, type: "expense" }
    );
    assert.equal(unknownCat, null);

    const incomeBank = parseAndValidateAiCategorization(
      JSON.stringify({
        categoryId: "cat-stipend",
        spendingSource: "wallet",
        walletId: "w-daily",
        isRecurring: true,
        confidence: "high",
        reason: "Internship stipend.",
      }),
      { categories: CATEGORIES, activeWallets: WALLETS, type: "income" }
    );
    assert.ok(incomeBank);
    assert.equal(incomeBank.spendingSource, "bank");
    assert.equal(incomeBank.walletId, null);
    assert.equal(incomeBank.isRecurring, false);
  });
});
