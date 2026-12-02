export const TRANSACTION_TYPES = ["expense", "income"] as const;
export type TransactionType = (typeof TRANSACTION_TYPES)[number];

export const PAYMENT_METHODS = ["UPI", "Cash", "Card", "Bank"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const RECURRENCES = ["weekly", "monthly"] as const;
export type Recurrence = (typeof RECURRENCES)[number];

export interface Category {
  id: string;
  user_id: string | null;
  name: string;
  type: TransactionType;
  icon: string;
  color: string;
}

export interface Transaction {
  id: string;
  category_id: string | null;
  type: TransactionType;
  amount: number;
  date: string;
  note: string | null;
  payment_method: PaymentMethod;
  is_recurring: boolean;
  recurrence: Recurrence | null;
  created_at: string;
}

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string };

export const TRANSACTION_COLUMNS =
  "id, category_id, type, amount, date, note, payment_method, is_recurring, recurrence, created_at";

export const CATEGORY_COLUMNS = "id, user_id, name, type, icon, color";

export function normalizeTransaction(row: Record<string, unknown>): Transaction {
  return {
    id: String(row.id),
    category_id: (row.category_id as string | null) ?? null,
    type: row.type as TransactionType,
    amount: Number(row.amount),
    date: String(row.date),
    note: (row.note as string | null) ?? null,
    payment_method: row.payment_method as PaymentMethod,
    is_recurring: Boolean(row.is_recurring),
    recurrence: (row.recurrence as Recurrence | null) ?? null,
    created_at: String(row.created_at),
  };
}
