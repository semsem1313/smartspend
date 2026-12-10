"use server";

import { refresh, revalidatePath } from "next/cache";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";
import {
  categoryInputSchema,
  transactionInputSchema,
  type CategoryInput,
  type TransactionInput,
} from "@/lib/finance/schemas";
import {
  CATEGORY_COLUMNS,
  TRANSACTION_COLUMNS,
  normalizeTransaction,
  type ActionResult,
  type Category,
  type Transaction,
} from "@/lib/finance/types";

type DbError = { code?: string; message: string } | null;

function friendlyError(error: DbError, fallback: string): string {
  if (!error) return fallback;
  if (error.code === "42P01" || error.code === "PGRST205") {
    return "Database tables are not set up yet. Run the SQL migrations in Supabase.";
  }
  if (error.code === "42703" || error.code === "PGRST204") {
    return "Run the Spending Wallets SQL migration in Supabase to enable source tracking.";
  }
  if (error.code === "23505") {
    return "A category with that name already exists.";
  }
  if (error.code === "42501") {
    return "You don't have permission to change this item.";
  }
  return fallback;
}

async function getAuthedClient() {
  if (!isSupabaseConfigured()) return null;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  return { supabase, user };
}

function toRow(values: ReturnType<typeof transactionInputSchema.parse>) {
  return {
    type: values.type,
    amount: values.amount,
    category_id: values.categoryId,
    date: values.date,
    note: values.note,
    payment_method: values.paymentMethod,
    spending_source: values.spendingSource,
    wallet_id: values.walletId,
    is_recurring: values.isRecurring,
    recurrence: values.recurrence,
  };
}

function revalidateFinanceRoutes() {
  revalidatePath("/dashboard");
  revalidatePath("/transactions");
  revalidatePath("/bank-wallet");
  revalidatePath("/wallets");
  revalidatePath("/budgets");
  revalidatePath("/reports");
  revalidatePath("/insights");
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function createTransaction(
  input: TransactionInput
): Promise<ActionResult<Transaction>> {
  const auth = await getAuthedClient();
  if (!auth) return { ok: false, error: "Please log in again." };

  const parsed = transactionInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const { data, error } = await auth.supabase
    .from("transactions")
    .insert({ ...toRow(parsed.data), user_id: auth.user.id })
    .select(TRANSACTION_COLUMNS)
    .single();

  if (error || !data) {
    return { ok: false, error: friendlyError(error, "Could not save the transaction.") };
  }

  revalidateFinanceRoutes();
  refresh();
  return { ok: true, data: normalizeTransaction(data) };
}

export async function updateTransaction(
  id: string,
  input: TransactionInput
): Promise<ActionResult<Transaction>> {
  const auth = await getAuthedClient();
  if (!auth) return { ok: false, error: "Please log in again." };
  if (!uuidPattern.test(id)) return { ok: false, error: "Invalid transaction." };

  const parsed = transactionInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const { data, error } = await auth.supabase
    .from("transactions")
    .update(toRow(parsed.data))
    .eq("id", id)
    .select(TRANSACTION_COLUMNS)
    .maybeSingle();

  if (error || !data) {
    return { ok: false, error: friendlyError(error, "Could not update the transaction.") };
  }

  revalidateFinanceRoutes();
  refresh();
  return { ok: true, data: normalizeTransaction(data) };
}

export async function deleteTransaction(id: string): Promise<ActionResult> {
  const auth = await getAuthedClient();
  if (!auth) return { ok: false, error: "Please log in again." };
  if (!uuidPattern.test(id)) return { ok: false, error: "Invalid transaction." };

  const { data, error } = await auth.supabase
    .from("transactions")
    .delete()
    .eq("id", id)
    .select("id");

  if (error || !data || data.length === 0) {
    return { ok: false, error: friendlyError(error, "Could not delete the transaction.") };
  }

  revalidateFinanceRoutes();
  refresh();
  return { ok: true, data: undefined };
}

export async function createCategory(
  input: CategoryInput
): Promise<ActionResult<Category>> {
  const auth = await getAuthedClient();
  if (!auth) return { ok: false, error: "Please log in again." };

  const parsed = categoryInputSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Invalid input." };
  }

  const { data, error } = await auth.supabase
    .from("categories")
    .insert({ ...parsed.data, user_id: auth.user.id })
    .select(CATEGORY_COLUMNS)
    .single();

  if (error || !data) {
    return { ok: false, error: friendlyError(error, "Could not create the category.") };
  }

  revalidateFinanceRoutes();
  refresh();
  return { ok: true, data: data as Category };
}

export async function deleteCategory(id: string): Promise<ActionResult> {
  const auth = await getAuthedClient();
  if (!auth) return { ok: false, error: "Please log in again." };
  if (!uuidPattern.test(id)) return { ok: false, error: "Invalid category." };

  const { data, error } = await auth.supabase
    .from("categories")
    .delete()
    .eq("id", id)
    .eq("user_id", auth.user.id)
    .select("id");

  if (error || !data || data.length === 0) {
    return {
      ok: false,
      error: friendlyError(error, "Only your own custom categories can be deleted."),
    };
  }

  revalidateFinanceRoutes();
  refresh();
  return { ok: true, data: undefined };
}
