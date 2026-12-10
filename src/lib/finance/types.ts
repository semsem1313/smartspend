export const TRANSACTION_TYPES = ["expense", "income", "refund"] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const SPENDING_SOURCES = ["bank", "wallet"] as const;
export type SpendingSource = (typeof SPENDING_SOURCES)[number];

export const PAYMENT_METHODS = ["UPI", "Cash", "Card", "Bank"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const RECURRENCES = ["weekly", "monthly"] as const;
export type Recurrence = (typeof RECURRENCES)[number];

export const WALLET_PERIODS = ["weekly", "monthly", "custom"] as const;
export type WalletPeriod = (typeof WALLET_PERIODS)[number];

export const ROLLOVER_POLICIES = [
  "carry_full",
  "carry_partial",
  "reset",
] as const;
export type RolloverPolicy = (typeof ROLLOVER_POLICIES)[number];

export const WALLET_ENTRY_TYPES = [
  "allocation",
  "withdrawal",
  "adjustment",
] as const;
export type WalletEntryType = (typeof WALLET_ENTRY_TYPES)[number];

export interface Category {
  id: string;
  user_id: string | null;
  name: string;
  type: "income" | "expense";
  icon: string;
  color: string;
}

export interface BankAccount {
  id: string;
  name: string;
  initial_balance: number;
  is_primary: boolean;
  created_at: string;
}

export interface CategoryBudget {
  id: string;
  category_id: string;
  month: string;
  amount: number;
  alert_threshold_pct: number;
  created_at: string;
}

export interface Wallet {
  id: string;
  name: string;
  description: string | null;
  budget_period: WalletPeriod;
  period_days: number | null;
  period_start_date: string;
  spending_limit: number;
  target_balance: number | null;
  rollover_policy: RolloverPolicy;
  rollover_percent: number;
  color: string;
  archived_at: string | null;
  created_at: string;
}

export interface WalletEntry {
  id: string;
  wallet_id: string;
  entry_type: WalletEntryType;
  amount: number;
  date: string;
  note: string | null;
  created_at: string;
}

export interface Transaction {
  id: string;
  category_id: string | null;
  type: TransactionType;
  amount: number;
  date: string;
  note: string | null;
  payment_method: PaymentMethod;
  spending_source: SpendingSource;
  wallet_id: string | null;
  is_recurring: boolean;
  recurrence: Recurrence | null;
  created_at: string;
}

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export const BANK_ACCOUNT_COLUMNS =
  "id, name, initial_balance, is_primary, created_at";

export const TRANSACTION_COLUMNS =
  "id, category_id, type, amount, date, note, payment_method, spending_source, wallet_id, is_recurring, recurrence, created_at";

export const CATEGORY_COLUMNS = "id, user_id, name, type, icon, color";

export const WALLET_COLUMNS =
  "id, name, description, budget_period, period_days, period_start_date, spending_limit, target_balance, rollover_policy, rollover_percent, color, archived_at, created_at";

export const WALLET_ENTRY_COLUMNS =
  "id, wallet_id, entry_type, amount, date, note, created_at";

export const CATEGORY_BUDGET_COLUMNS =
  "id, category_id, month, amount, alert_threshold_pct, created_at";

export function normalizeBankAccount(row: Record<string, unknown>): BankAccount {
  return {
    id: String(row.id),
    name: String(row.name),
    initial_balance: Number(row.initial_balance ?? 0),
    is_primary: Boolean(row.is_primary ?? true),
    created_at: String(row.created_at),
  };
}

export function normalizeTransaction(row: Record<string, unknown>): Transaction {
  return {
    id: String(row.id),
    category_id: (row.category_id as string | null) ?? null,
    type: row.type as TransactionType,
    amount: Number(row.amount),
    date: String(row.date),
    note: (row.note as string | null) ?? null,
    payment_method: row.payment_method as PaymentMethod,
    spending_source: ((row.spending_source as SpendingSource | undefined) ??
      "bank") as SpendingSource,
    wallet_id: (row.wallet_id as string | null | undefined) ?? null,
    is_recurring: Boolean(row.is_recurring),
    recurrence: (row.recurrence as Recurrence | null) ?? null,
    created_at: String(row.created_at),
  };
}

export function normalizeWallet(row: Record<string, unknown>): Wallet {
  return {
    id: String(row.id),
    name: String(row.name),
    description: (row.description as string | null) ?? null,
    budget_period: row.budget_period as WalletPeriod,
    period_days:
      row.period_days !== null && row.period_days !== undefined
        ? Number(row.period_days)
        : null,
    period_start_date: String(row.period_start_date),
    spending_limit: Number(row.spending_limit),
    target_balance:
      row.target_balance !== null && row.target_balance !== undefined
        ? Number(row.target_balance)
        : null,
    rollover_policy: row.rollover_policy as RolloverPolicy,
    rollover_percent: Number(row.rollover_percent ?? 100),
    color: String(row.color ?? "#10b981"),
    archived_at: (row.archived_at as string | null) ?? null,
    created_at: String(row.created_at),
  };
}

export function normalizeWalletEntry(row: Record<string, unknown>): WalletEntry {
  return {
    id: String(row.id),
    wallet_id: String(row.wallet_id),
    entry_type: row.entry_type as WalletEntryType,
    amount: Number(row.amount),
    date: String(row.date),
    note: (row.note as string | null) ?? null,
    created_at: String(row.created_at),
  };
}

export function normalizeCategoryBudget(
  row: Record<string, unknown>
): CategoryBudget {
  return {
    id: String(row.id),
    category_id: String(row.category_id),
    month: String(row.month),
    amount: Number(row.amount),
    alert_threshold_pct: Number(row.alert_threshold_pct ?? 80),
    created_at: String(row.created_at),
  };
}
