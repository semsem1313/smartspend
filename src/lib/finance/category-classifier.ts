import { suggestTransactionSource } from "./source-classifier.ts";
import type {
  Category,
  SpendingSource,
  Transaction,
  TransactionType,
  Wallet,
} from "./types.ts";

export interface CategorySuggestion {
  categoryId: string;
  categoryName: string;
  confidence: "high" | "medium" | "low";
  reason: string;
  spendingSource: SpendingSource | null;
  walletId: string | null;
  isRecurring: boolean;
  engine: "gemini" | "history" | "rules";
}

interface KeywordRule {
  label: string;
  keywords: string[];
  categoryPatterns: RegExp[];
  recurringHint?: boolean;
}

const EXPENSE_RULES: KeywordRule[] = [
  {
    label: "subscription",
    keywords: [
      "spotify",
      "netflix",
      "prime",
      "youtube premium",
      "hotstar",
      "jiohotstar",
      "icloud",
      "apple one",
      "chatgpt",
      "notion",
      "subscription",
      "membership",
    ],
    categoryPatterns: [/subscrip/i, /stream/i, /entertain/i, /bill/i],
    recurringHint: true,
  },
  {
    label: "snacks & beverages",
    keywords: [
      "snack",
      "snacks",
      "chai",
      "tea",
      "coffee",
      "samosa",
      "maggi",
      "bakery",
      "juice",
      "cafe",
      "starbucks",
      "blinkit",
      "zepto",
      "instamart",
      "cold drink",
      "biscuit",
    ],
    categoryPatterns: [/snack|tea|cafe|coffee|beverag/i, /mess|canteen|food/i],
  },
  {
    label: "food & meals",
    keywords: [
      "mess",
      "canteen",
      "tiffin",
      "lunch",
      "dinner",
      "breakfast",
      "swiggy",
      "zomato",
      "dominos",
      "pizza",
      "burger",
      "biryani",
      "restaurant",
      "food",
    ],
    categoryPatterns: [/mess|canteen|food|dining|meal/i, /snack|tea/i],
  },
  {
    label: "travel & commute",
    keywords: [
      "metro",
      "auto",
      "rickshaw",
      "rapido",
      "uber",
      "ola",
      "bus",
      "train",
      "irctc",
      "cab",
      "petrol",
      "fuel",
      "flight",
      "travel",
      "ticket",
    ],
    categoryPatterns: [/travel|transport|commute|fuel/i],
  },
  {
    label: "hostel & rent",
    keywords: ["hostel", "rent", "pg", "flat", "room", "maintenance", "electricity"],
    categoryPatterns: [/hostel|rent|hous|room|accommod/i, /bill|utilit/i],
    recurringHint: true,
  },
  {
    label: "academics & study",
    keywords: [
      "xerox",
      "photocopy",
      "print",
      "printing",
      "book",
      "books",
      "notebook",
      "stationery",
      "tuition",
      "exam",
      "course",
      "udemy",
      "coursera",
      "assignment",
      "lab manual",
      "pen",
      "college fee",
    ],
    categoryPatterns: [/academic|study|education|book|stationery/i],
  },
  {
    label: "clubs & campus societies",
    keywords: [
      "society",
      "club",
      "fest",
      "hackathon",
      "event",
      "cultural",
      "ieee",
      "gdsc",
      "merch",
    ],
    categoryPatterns: [/society|club|fest|event|campus/i],
  },
  {
    label: "entertainment",
    keywords: [
      "movie",
      "pvr",
      "inox",
      "bookmyshow",
      "concert",
      "bowling",
      "game",
      "steam",
      "outing",
      "party",
    ],
    categoryPatterns: [/entertain|movie|fun|leisure/i],
  },
  {
    label: "shopping",
    keywords: [
      "amazon",
      "flipkart",
      "myntra",
      "ajio",
      "meesho",
      "nykaa",
      "clothes",
      "shoes",
      "shirt",
      "jeans",
      "tshirt",
      "t-shirt",
      "charger",
      "earphone",
      "shopping",
    ],
    categoryPatterns: [/shop|cloth|fashion|accessor/i],
  },
  {
    label: "mobile & bills",
    keywords: [
      "recharge",
      "jio",
      "airtel",
      "bsnl",
      "wifi",
      "wi-fi",
      "broadband",
      "mobile bill",
      "data pack",
      "electricity bill",
      "water bill",
      "emi",
      "loan",
      "insurance",
      "premium",
    ],
    categoryPatterns: [/recharge|mobile|phone|bill|utilit|wifi|internet/i, /subscrip/i],
    recurringHint: true,
  },
  {
    label: "health & fitness",
    keywords: [
      "pharmacy",
      "medicine",
      "medical",
      "apollo",
      "1mg",
      "clinic",
      "doctor",
      "hospital",
      "gym",
      "protein",
      "fitness",
      "health",
    ],
    categoryPatterns: [/health|medic|gym|fitness|doctor|care/i],
  },
];

const INCOME_RULES: KeywordRule[] = [
  {
    label: "allowance",
    keywords: [
      "allowance",
      "parents",
      "dad",
      "mom",
      "papa",
      "mummy",
      "pocket money",
      "family",
      "home",
    ],
    categoryPatterns: [/allow|family|parent|pocket/i],
  },
  {
    label: "stipend & salary",
    keywords: ["stipend", "internship", "intern", "salary", "payroll", "wages"],
    categoryPatterns: [/stipend|intern|salary|job|work/i],
  },
  {
    label: "freelance",
    keywords: [
      "freelance",
      "client",
      "project",
      "gig",
      "fiverr",
      "upwork",
      "commission",
    ],
    categoryPatterns: [/freelance|gig|project|side|business/i],
  },
  {
    label: "scholarship",
    keywords: ["scholarship", "grant", "prize", "award", "bounty"],
    categoryPatterns: [/scholar|award|prize|grant/i],
  },
  {
    label: "gift & other income",
    keywords: ["gift", "birthday", "diwali", "cashback", "bonus", "reward"],
    categoryPatterns: [/gift|bonus|other|misc|cashback/i],
  },
];

function findMatchingCategory(
  patterns: RegExp[],
  categories: Category[]
): Category | null {
  for (const pattern of patterns) {
    const match = categories.find((c) => pattern.test(c.name));
    if (match) return match;
  }
  return null;
}

function findHistoricalCategoryMatch(
  note: string,
  validCategories: Map<string, Category>,
  historicalTransactions: Transaction[]
): { transaction: Transaction; category: Category } | null {
  const clean = note.trim().toLowerCase();
  if (clean.length < 3) return null;

  for (const txn of historicalTransactions) {
    if (!txn.category_id) continue;
    const cat = validCategories.get(txn.category_id);
    if (!cat) continue;

    const prevNote = txn.note?.trim().toLowerCase();
    if (!prevNote || prevNote.length < 3) continue;

    if (
      prevNote === clean ||
      prevNote.includes(clean) ||
      clean.includes(prevNote)
    ) {
      return { transaction: txn, category: cat };
    }
  }

  return null;
}

export function suggestCategoryLocally(params: {
  note: string;
  amount: number;
  type: TransactionType;
  categories: Category[];
  historicalTransactions: Transaction[];
  activeWallets: Wallet[];
}): CategorySuggestion | null {
  const {
    note,
    amount,
    type,
    categories,
    historicalTransactions,
    activeWallets,
  } = params;

  const cleanNote = note.trim();
  if (cleanNote.length < 2) return null;

  const effectiveType: "income" | "expense" =
    type === "income" ? "income" : "expense";
  const eligibleCategories = categories.filter((c) => c.type === effectiveType);
  if (eligibleCategories.length === 0) return null;

  const validCategoryMap = new Map(eligibleCategories.map((c) => [c.id, c]));

  // 1. Check user's own past transactions first
  const historyMatch = findHistoricalCategoryMatch(
    cleanNote,
    validCategoryMap,
    historicalTransactions
  );
  if (historyMatch) {
    const sourceSug = suggestTransactionSource({
      type,
      note: cleanNote,
      amount,
      categoryName: historyMatch.category.name,
      isRecurring: historyMatch.transaction.is_recurring,
      historicalTransactions,
      activeWallets,
    });
    return {
      categoryId: historyMatch.category.id,
      categoryName: historyMatch.category.name,
      confidence: "high",
      reason: `Matched your past "${historyMatch.transaction.note}" entry under ${historyMatch.category.name}.`,
      spendingSource:
        type === "income" ? "bank" : (sourceSug?.source ?? null),
      walletId:
        type === "income"
          ? null
          : sourceSug?.source === "wallet"
            ? sourceSug.walletId
            : null,
      isRecurring:
        type === "expense" ? historyMatch.transaction.is_recurring : false,
      engine: "history",
    };
  }

  // 2. Match Indian student keyword rules against user's categories
  const noteLower = cleanNote.toLowerCase();
  const rules = effectiveType === "income" ? INCOME_RULES : EXPENSE_RULES;

  for (const rule of rules) {
    const matchedKeyword = rule.keywords.find((kw) => noteLower.includes(kw));
    if (!matchedKeyword) continue;

    const category = findMatchingCategory(
      rule.categoryPatterns,
      eligibleCategories
    );
    if (!category) continue;

    const recurringHint = type === "expense" && Boolean(rule.recurringHint);
    const sourceSug = suggestTransactionSource({
      type,
      note: cleanNote,
      amount,
      categoryName: category.name,
      isRecurring: recurringHint,
      historicalTransactions,
      activeWallets,
    });

    return {
      categoryId: category.id,
      categoryName: category.name,
      confidence: "medium",
      reason: `Matched "${matchedKeyword}" (${rule.label}) → ${category.name}.`,
      spendingSource:
        type === "income" ? "bank" : (sourceSug?.source ?? null),
      walletId:
        type === "income"
          ? null
          : sourceSug?.source === "wallet"
            ? sourceSug.walletId
            : null,
      isRecurring: recurringHint,
      engine: "rules",
    };
  }

  return null;
}

function stripJsonCodeFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenceMatch ? fenceMatch[1].trim() : trimmed;
}

export function parseAndValidateAiCategorization(
  rawText: string | null | undefined,
  params: {
    categories: Category[];
    activeWallets: Wallet[];
    type: TransactionType;
  }
): CategorySuggestion | null {
  if (!rawText) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(stripJsonCodeFences(rawText));
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== "object") return null;
  const record = parsed as Record<string, unknown>;

  const effectiveType: "income" | "expense" =
    params.type === "income" ? "income" : "expense";
  const categoryId =
    typeof record.categoryId === "string" ? record.categoryId.trim() : "";

  const matchedCategory = params.categories.find(
    (c) => c.id === categoryId && c.type === effectiveType
  );
  if (!matchedCategory) return null;

  const rawConfidence =
    typeof record.confidence === "string" ? record.confidence : "medium";
  const confidence: "high" | "medium" | "low" =
    rawConfidence === "high" ||
    rawConfidence === "medium" ||
    rawConfidence === "low"
      ? rawConfidence
      : "medium";

  const reason =
    typeof record.reason === "string" && record.reason.trim().length > 0
      ? record.reason.trim().slice(0, 180)
      : `Suggested ${matchedCategory.name} based on transaction details.`;

  let spendingSource: SpendingSource = "bank";
  let walletId: string | null = null;

  if (params.type !== "income") {
    const rawSource =
      record.spendingSource === "wallet" ? "wallet" : "bank";
    if (rawSource === "wallet" && params.activeWallets.length > 0) {
      const requestedWalletId =
        typeof record.walletId === "string" ? record.walletId.trim() : "";
      const validWallet = params.activeWallets.find(
        (w) => w.id === requestedWalletId
      );
      if (validWallet) {
        spendingSource = "wallet";
        walletId = validWallet.id;
      } else {
        const preferred =
          params.activeWallets.find((w) =>
            /daily|spend|pocket|week/i.test(w.name)
          ) ?? params.activeWallets[0];
        spendingSource = "wallet";
        walletId = preferred.id;
      }
    }
  }

  const isRecurring =
    params.type === "expense" && Boolean(record.isRecurring);

  return {
    categoryId: matchedCategory.id,
    categoryName: matchedCategory.name,
    confidence,
    reason,
    spendingSource,
    walletId,
    isRecurring,
    engine: "gemini",
  };
}
