"use server";

import { refresh, revalidatePath } from "next/cache";
import {
  bankAccountInputSchema,
  bankIncomeInputSchema,
  type BankAccountInput,
  type BankIncomeInput,
} from "@/lib/finance/schemas";
import {
  BANK_ACCOUNT_COLUMNS,
  TRANSACTION_COLUMNS,
  normalizeBankAccount,
  normalizeTransaction,
  type ActionResult,
  type BankAccount,
  type Transaction,
} from "@/lib/finance/types";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

type DbError = { code?: string; message: string } | null;

function friendlyError(error: DbError, fallback: string): string {
  if (!error) return fallback;
  if (error.code === "42P01" || error.code === "PGRST205") {
    return "Run the Bank & Wallet SQL migration in Supabase first.";
  }
  if (error.code === "42501") {
    return "You don't have permission to modify this bank account.";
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

function revalidateAllFinanceRoutes() {
  revalidatePath("/bank-wallet");
  revalidatePath("/wallets");
  revalidatePath("/dashboard");
  revalidatePath("/transactions");
  revalidatePath("/budgets");
  revalidatePath("/reports");
  revalidatePath("/insights");
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function setupPrimaryBank(
  input: BankAccountInput
): Promise<ActionResult<BankAccount>> {
  const auth = await getAuthedClient();
  if (!auth) return { ok: false, error: "Please log in again." };

  const parsed = bankAccountInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid bank details.",
    };
  }

  const { data: existing } = await auth.supabase
    .from("bank_accounts")
    .select("id")
    .eq("is_primary", true)
    .maybeSingle();

  if (existing) {
    const { data, error } = await auth.supabase
      .from("bank_accounts")
      .update({
        name: parsed.data.name,
        initial_balance: parsed.data.initialBalance,
      })
      .eq("id", existing.id)
      .select(BANK_ACCOUNT_COLUMNS)
      .single();

    if (error || !data) {
      return {
        ok: false,
        error: friendlyError(error, "Could not update your primary bank."),
      };
    }

    revalidateAllFinanceRoutes();
    refresh();
    return {
      ok: true,
      data: normalizeBankAccount(data as Record<string, unknown>),
    };
  }

  const { data, error } = await auth.supabase
    .from("bank_accounts")
    .insert({
      user_id: auth.user.id,
      name: parsed.data.name,
      initial_balance: parsed.data.initialBalance,
      is_primary: true,
    })
    .select(BANK_ACCOUNT_COLUMNS)
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: friendlyError(error, "Could not set up your primary bank."),
    };
  }

  revalidateAllFinanceRoutes();
  refresh();
  return {
    ok: true,
    data: normalizeBankAccount(data as Record<string, unknown>),
  };
}

export async function updatePrimaryBank(
  id: string,
  input: BankAccountInput
): Promise<ActionResult<BankAccount>> {
  const auth = await getAuthedClient();
  if (!auth) return { ok: false, error: "Please log in again." };
  if (!uuidPattern.test(id)) return { ok: false, error: "Invalid bank account." };

  const parsed = bankAccountInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid bank details.",
    };
  }

  const { data, error } = await auth.supabase
    .from("bank_accounts")
    .update({
      name: parsed.data.name,
      initial_balance: parsed.data.initialBalance,
    })
    .eq("id", id)
    .select(BANK_ACCOUNT_COLUMNS)
    .maybeSingle();

  if (error || !data) {
    return {
      ok: false,
      error: friendlyError(error, "Could not update your primary bank."),
    };
  }

  revalidateAllFinanceRoutes();
  refresh();
  return {
    ok: true,
    data: normalizeBankAccount(data as Record<string, unknown>),
  };
}

export async function addBankIncome(
  input: BankIncomeInput
): Promise<ActionResult<Transaction>> {
  const auth = await getAuthedClient();
  if (!auth) return { ok: false, error: "Please log in again." };

  const parsed = bankIncomeInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid income details.",
    };
  }

  const { data: bankRow, error: bankErr } = await auth.supabase
    .from("bank_accounts")
    .select("id")
    .eq("is_primary", true)
    .maybeSingle();

  if (bankErr) {
    return {
      ok: false,
      error: friendlyError(bankErr, "Could not verify primary bank account."),
    };
  }

  if (!bankRow) {
    return {
      ok: false,
      error: "Set up your Primary Bank account before adding bank income.",
    };
  }

  const values = parsed.data;
  const { data, error } = await auth.supabase
    .from("transactions")
    .insert({
      user_id: auth.user.id,
      type: "income",
      amount: values.amount,
      category_id: values.categoryId,
      date: values.date,
      note: values.note,
      payment_method: values.paymentMethod,
      spending_source: "bank",
      wallet_id: null,
      is_recurring: values.isRecurring,
      recurrence: values.recurrence,
    })
    .select(TRANSACTION_COLUMNS)
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: friendlyError(error, "Could not record bank income."),
    };
  }

  revalidateAllFinanceRoutes();
  refresh();
  return {
    ok: true,
    data: normalizeTransaction(data as Record<string, unknown>),
  };
}
