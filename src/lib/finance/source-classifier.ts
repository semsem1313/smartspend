import type { SpendingSource, Transaction, TransactionType, Wallet } from "./types";

export interface SourceSuggestion {
  source: SpendingSource;
  walletId: string | null;
  confidence: "high" | "medium";
  reason: string;
}

const BANK_RECURRING_KEYWORDS = [
  "spotify",
  "netflix",
  "prime",
  "youtube",
  "hotstar",
  "icloud",
  "apple one",
  "rent",
  "emi",
  "loan",
  "insurance",
  "premium",
  "hostel",
  "tuition",
  "society fee",
  "wifi",
  "wi-fi",
  "broadband",
  "electricity",
  "subscription",
];

const WALLET_MICRO_KEYWORDS = [
  "snack",
  "snacks",
  "chai",
  "tea",
  "coffee",
  "samosa",
  "canteen",
  "mess",
  "tiffin",
  "food",
  "zomato",
  "swiggy",
  "blinkit",
  "zepto",
  "instamart",
  "amazon",
  "flipkart",
  "auto",
  "rickshaw",
  "metro",
  "bus",
  "rapido",
  "uber",
  "ola",
  "xerox",
  "print",
  "stationery",
  "lunch",
  "dinner",
  "breakfast",
  "bakery",
  "juice",
];

const WALLET_CATEGORY_KEYWORDS = [
  "food",
  "mess",
  "canteen",
  "snack",
  "travel",
  "shopping",
  "entertainment",
];

const BANK_CATEGORY_KEYWORDS = [
  "hostel",
  "rent",
  "subscription",
  "recharge",
  "bill",
  "society",
  "academics",
];

function pickDefaultWallet(activeWallets: Wallet[]): Wallet | null {
  if (activeWallets.length === 0) return null;
  const preferred = activeWallets.find((w) =>
    /daily|spend|pocket|week/i.test(w.name)
  );
  return preferred ?? activeWallets[0];
}

function findHistoricalMatch(
  note: string,
  historicalTransactions: Transaction[],
  activeWalletIds: Set<string>
): Transaction | null {
  const clean = note.trim().toLowerCase();
  if (clean.length < 3) return null;

  for (const txn of historicalTransactions) {
    const prevNote = txn.note?.trim().toLowerCase();
    if (!prevNote || prevNote.length < 3) continue;
    if (prevNote === clean || prevNote.includes(clean) || clean.includes(prevNote)) {
      if (
        txn.spending_source === "wallet" &&
        (!txn.wallet_id || !activeWalletIds.has(txn.wallet_id))
      ) {
        continue;
      }
      return txn;
    }
  }

  return null;
}

export function suggestTransactionSource(params: {
  type: TransactionType;
  note: string;
  amount: number;
  categoryName?: string | null;
  isRecurring: boolean;
  historicalTransactions: Transaction[];
  activeWallets: Wallet[];
}): SourceSuggestion | null {
  const {
    type,
    note,
    amount,
    categoryName,
    isRecurring,
    historicalTransactions,
    activeWallets,
  } = params;

  const activeWalletIds = new Set(activeWallets.map((w) => w.id));
  const defaultWallet = pickDefaultWallet(activeWallets);
  const noteLower = note.trim().toLowerCase();
  const catLower = (categoryName ?? "").trim().toLowerCase();

  if (type === "income") {
    return {
      source: "bank",
      walletId: null,
      confidence: "high",
      reason: "Income credits usually arrive in your primary bank account.",
    };
  }

  const historyMatch = findHistoricalMatch(
    note,
    historicalTransactions,
    activeWalletIds
  );

  if (type === "refund") {
    if (historyMatch && historyMatch.spending_source === "wallet" && historyMatch.wallet_id) {
      const matchedWallet = activeWallets.find(
        (w) => w.id === historyMatch.wallet_id
      );
      if (matchedWallet) {
        return {
          source: "wallet",
          walletId: matchedWallet.id,
          confidence: "high",
          reason: `Previous "${historyMatch.note}" transaction used ${matchedWallet.name}; refund restores its balance.`,
        };
      }
    }
    if (
      defaultWallet &&
      WALLET_MICRO_KEYWORDS.some((kw) => noteLower.includes(kw))
    ) {
      return {
        source: "wallet",
        walletId: defaultWallet.id,
        confidence: "medium",
        reason: `Looks like a refund for an everyday purchase; restoring ${defaultWallet.name}.`,
      };
    }
    return {
      source: "bank",
      walletId: null,
      confidence: "medium",
      reason: "Assign to the bank account or switch to the wallet that paid.",
    };
  }

  if (isRecurring) {
    return {
      source: "bank",
      walletId: null,
      confidence: "high",
      reason:
        "Recurring payments and automated deductions stay linked to your primary bank account.",
    };
  }

  const matchedBankKeyword = BANK_RECURRING_KEYWORDS.find((kw) =>
    noteLower.includes(kw)
  );
  if (matchedBankKeyword) {
    return {
      source: "bank",
      walletId: null,
      confidence: "high",
      reason: `Detected "${matchedBankKeyword}" — recurring bills and subscriptions are tracked under Primary Bank.`,
    };
  }

  if (historyMatch) {
    if (historyMatch.spending_source === "wallet" && historyMatch.wallet_id) {
      const matchedWallet = activeWallets.find(
        (w) => w.id === historyMatch.wallet_id
      );
      if (matchedWallet) {
        return {
          source: "wallet",
          walletId: matchedWallet.id,
          confidence: "high",
          reason: `Matched your past "${historyMatch.note}" entries assigned to ${matchedWallet.name}.`,
        };
      }
    } else {
      return {
        source: "bank",
        walletId: null,
        confidence: "high",
        reason: `Matched your past "${historyMatch.note}" entries paid from Primary Bank.`,
      };
    }
  }

  if (defaultWallet) {
    const matchedWalletKeyword = WALLET_MICRO_KEYWORDS.find((kw) =>
      noteLower.includes(kw)
    );
    if (matchedWalletKeyword) {
      return {
        source: "wallet",
        walletId: defaultWallet.id,
        confidence: "high",
        reason: `"${matchedWalletKeyword}" looks like an everyday spend suited for ${defaultWallet.name}.`,
      };
    }

    if (
      catLower &&
      WALLET_CATEGORY_KEYWORDS.some((kw) => catLower.includes(kw)) &&
      (!Number.isFinite(amount) || amount <= 1500)
    ) {
      return {
        source: "wallet",
        walletId: defaultWallet.id,
        confidence: "medium",
        reason: `${categoryName} is typically an everyday discretionary spend from ${defaultWallet.name}.`,
      };
    }

    if (
      Number.isFinite(amount) &&
      amount > 0 &&
      amount <= 500 &&
      !BANK_CATEGORY_KEYWORDS.some((kw) => catLower.includes(kw))
    ) {
      return {
        source: "wallet",
        walletId: defaultWallet.id,
        confidence: "medium",
        reason: `Small ₹${amount} spend fits everyday wallet tracking (${defaultWallet.name}).`,
      };
    }
  }

  if (
    (Number.isFinite(amount) && amount >= 2000) ||
    BANK_CATEGORY_KEYWORDS.some((kw) => catLower.includes(kw))
  ) {
    return {
      source: "bank",
      walletId: null,
      confidence: "medium",
      reason:
        "Larger payments and fixed bills are typically settled from your Primary Bank account.",
    };
  }

  return null;
}
