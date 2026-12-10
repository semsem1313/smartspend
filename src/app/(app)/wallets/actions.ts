"use server";

import { refresh, revalidatePath } from "next/cache";
import {
  walletEntryInputSchema,
  walletInputSchema,
  type WalletEntryInput,
  type WalletInput,
} from "@/lib/finance/schemas";
import {
  BANK_ACCOUNT_COLUMNS,
  TRANSACTION_COLUMNS,
  WALLET_COLUMNS,
  WALLET_ENTRY_COLUMNS,
  normalizeBankAccount,
  normalizeTransaction,
  normalizeWallet,
  normalizeWalletEntry,
  type ActionResult,
  type Wallet,
  type WalletEntry,
} from "@/lib/finance/types";
import {
  computeConsolidatedSummary,
  computeWalletMetrics,
  round2,
  validateWalletAllocation,
} from "@/lib/finance/wallet-engine";
import { formatINR, todayISODate } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

type DbError = { code?: string; message: string } | null;

function friendlyError(error: DbError, fallback: string): string {
  if (!error) return fallback;
  if (error.code === "42P01" || error.code === "PGRST205") {
    return "Bank & Wallet database tables are not set up yet. Run the SQL migrations in Supabase.";
  }
  if (error.code === "23505") {
    return "An active wallet with that name already exists.";
  }
  if (error.code === "42501") {
    return "You don't have permission to modify this wallet.";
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

function revalidateWalletRoutes(walletId?: string) {
  revalidatePath("/bank-wallet");
  revalidatePath("/wallets");
  revalidatePath("/dashboard");
  revalidatePath("/transactions");
  revalidatePath("/budgets");
  revalidatePath("/reports");
  revalidatePath("/insights");
  if (walletId) {
    revalidatePath(`/bank-wallet/${walletId}`);
    revalidatePath(`/wallets/${walletId}`);
  }
}

async function fetchServerAccountState(
  supabase: Awaited<ReturnType<typeof createClient>>
) {
  const [bankRes, walletsRes, entriesRes, txnsRes] = await Promise.all([
    supabase
      .from("bank_accounts")
      .select(BANK_ACCOUNT_COLUMNS)
      .eq("is_primary", true)
      .maybeSingle(),
    supabase.from("wallets").select(WALLET_COLUMNS),
    supabase.from("wallet_entries").select(WALLET_ENTRY_COLUMNS),
    supabase.from("transactions").select(TRANSACTION_COLUMNS),
  ]);

  if (bankRes.error) {
    return {
      ok: false as const,
      error: friendlyError(
        bankRes.error,
        "Run the Bank & Wallet SQL migration first."
      ),
    };
  }

  const primaryBank = bankRes.data
    ? normalizeBankAccount(bankRes.data as Record<string, unknown>)
    : null;
  const wallets = (walletsRes.data ?? []).map((r) =>
    normalizeWallet(r as Record<string, unknown>)
  );
  const entries = (entriesRes.data ?? []).map((r) =>
    normalizeWalletEntry(r as Record<string, unknown>)
  );
  const transactions = (txnsRes.data ?? []).map((r) =>
    normalizeTransaction(r as Record<string, unknown>)
  );

  const summary = computeConsolidatedSummary(
    wallets,
    entries,
    transactions,
    todayISODate(),
    primaryBank
  );

  return {
    ok: true as const,
    primaryBank,
    wallets,
    entries,
    transactions,
    summary,
  };
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function createWallet(
  input: WalletInput
): Promise<ActionResult<Wallet>> {
  const auth = await getAuthedClient();
  if (!auth) return { ok: false, error: "Please log in again." };

  const parsed = walletInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid wallet details.",
    };
  }

  const values = parsed.data;
  const state = await fetchServerAccountState(auth.supabase);
  if (!state.ok) return state;

  const allocCheck = validateWalletAllocation({
    amount: values.initialAllocation,
    availableBankBalance: state.summary.bankBalance,
    hasPrimaryBank: Boolean(state.primaryBank),
  });
  if (!allocCheck.ok) return allocCheck;

  const { data: walletRow, error: walletError } = await auth.supabase
    .from("wallets")
    .insert({
      user_id: auth.user.id,
      name: values.name,
      description: values.description,
      budget_period: values.budgetPeriod,
      period_days: values.periodDays,
      period_start_date: values.periodStartDate,
      spending_limit: values.spendingLimit,
      target_balance: values.targetBalance,
      rollover_policy: values.rolloverPolicy,
      rollover_percent: values.rolloverPercent,
      color: values.color,
    })
    .select(WALLET_COLUMNS)
    .single();

  if (walletError || !walletRow) {
    return {
      ok: false,
      error: friendlyError(walletError, "Could not create the spending wallet."),
    };
  }

  const wallet = normalizeWallet(walletRow as Record<string, unknown>);

  if (values.initialAllocation > 0) {
    const { error: entryError } = await auth.supabase
      .from("wallet_entries")
      .insert({
        user_id: auth.user.id,
        wallet_id: wallet.id,
        entry_type: "allocation",
        amount: values.initialAllocation,
        date: values.periodStartDate,
        note: `Initial allocation from ${state.primaryBank?.name ?? "Primary Bank"}`,
      });

    if (entryError) {
      await auth.supabase.from("wallets").delete().eq("id", wallet.id);
      return {
        ok: false,
        error: "Wallet could not record initial allocation. Please try again.",
      };
    }
  }

  revalidateWalletRoutes(wallet.id);
  refresh();
  return { ok: true, data: wallet };
}

export async function updateWallet(
  id: string,
  input: WalletInput
): Promise<ActionResult<Wallet>> {
  const auth = await getAuthedClient();
  if (!auth) return { ok: false, error: "Please log in again." };
  if (!uuidPattern.test(id)) return { ok: false, error: "Invalid wallet." };

  const parsed = walletInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid wallet details.",
    };
  }

  const values = parsed.data;
  const { data, error } = await auth.supabase
    .from("wallets")
    .update({
      name: values.name,
      description: values.description,
      budget_period: values.budgetPeriod,
      period_days: values.periodDays,
      period_start_date: values.periodStartDate,
      spending_limit: values.spendingLimit,
      target_balance: values.targetBalance,
      rollover_policy: values.rolloverPolicy,
      rollover_percent: values.rolloverPercent,
      color: values.color,
    })
    .eq("id", id)
    .select(WALLET_COLUMNS)
    .maybeSingle();

  if (error || !data) {
    return {
      ok: false,
      error: friendlyError(error, "Could not update the wallet."),
    };
  }

  revalidateWalletRoutes(id);
  refresh();
  return { ok: true, data: normalizeWallet(data as Record<string, unknown>) };
}

export async function deleteOrArchiveWallet(
  id: string
): Promise<ActionResult<{ archived: boolean }>> {
  const auth = await getAuthedClient();
  if (!auth) return { ok: false, error: "Please log in again." };
  if (!uuidPattern.test(id)) return { ok: false, error: "Invalid wallet." };

  const [txnsRes, entriesRes] = await Promise.all([
    auth.supabase
      .from("transactions")
      .select("id", { count: "exact", head: true })
      .eq("wallet_id", id),
    auth.supabase
      .from("wallet_entries")
      .select("id", { count: "exact", head: true })
      .eq("wallet_id", id),
  ]);

  const hasHistory =
    (txnsRes.count ?? 0) > 0 || (entriesRes.count ?? 0) > 0;

  if (hasHistory) {
    const { data, error } = await auth.supabase
      .from("wallets")
      .update({ archived_at: new Date().toISOString() })
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error || !data) {
      return {
        ok: false,
        error: friendlyError(error, "Could not archive wallet."),
      };
    }

    revalidateWalletRoutes(id);
    refresh();
    return { ok: true, data: { archived: true } };
  }

  const { data, error } = await auth.supabase
    .from("wallets")
    .delete()
    .eq("id", id)
    .select("id");

  if (error || !data || data.length === 0) {
    return {
      ok: false,
      error: friendlyError(error, "Could not delete wallet."),
    };
  }

  revalidateWalletRoutes(id);
  refresh();
  return { ok: true, data: { archived: false } };
}

export async function restoreWallet(id: string): Promise<ActionResult> {
  const auth = await getAuthedClient();
  if (!auth) return { ok: false, error: "Please log in again." };
  if (!uuidPattern.test(id)) return { ok: false, error: "Invalid wallet." };

  const { data, error } = await auth.supabase
    .from("wallets")
    .update({ archived_at: null })
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return {
      ok: false,
      error: friendlyError(error, "Could not restore wallet."),
    };
  }

  revalidateWalletRoutes(id);
  refresh();
  return { ok: true, data: undefined };
}

export async function addWalletEntry(
  input: WalletEntryInput
): Promise<ActionResult<WalletEntry>> {
  const auth = await getAuthedClient();
  if (!auth) return { ok: false, error: "Please log in again." };

  const parsed = walletEntryInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid transfer entry.",
    };
  }

  const values = parsed.data;
  const state = await fetchServerAccountState(auth.supabase);
  if (!state.ok) return state;

  if (values.entryType === "allocation") {
    const allocCheck = validateWalletAllocation({
      amount: values.amount,
      availableBankBalance: state.summary.bankBalance,
      hasPrimaryBank: Boolean(state.primaryBank),
    });
    if (!allocCheck.ok) return allocCheck;
  } else if (values.entryType === "withdrawal") {
    const targetWallet = state.wallets.find((w) => w.id === values.walletId);
    if (!targetWallet) {
      return { ok: false, error: "Wallet not found." };
    }
    const walletBalance = computeWalletMetrics(
      targetWallet,
      state.entries,
      state.transactions,
      todayISODate()
    ).totalLifetimeBalance;

    if (values.amount > round2(Math.max(0, walletBalance))) {
      return {
        ok: false,
        error: `Cannot return ${formatINR(values.amount)} — wallet only holds ${formatINR(Math.max(0, walletBalance))}.`,
      };
    }
  }

  const { data, error } = await auth.supabase
    .from("wallet_entries")
    .insert({
      user_id: auth.user.id,
      wallet_id: values.walletId,
      entry_type: values.entryType,
      amount: values.amount,
      date: values.date,
      note: values.note,
    })
    .select(WALLET_ENTRY_COLUMNS)
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: friendlyError(error, "Could not record wallet entry."),
    };
  }

  revalidateWalletRoutes(values.walletId);
  refresh();
  return {
    ok: true,
    data: normalizeWalletEntry(data as Record<string, unknown>),
  };
}

export async function deleteWalletEntry(
  id: string,
  walletId?: string
): Promise<ActionResult> {
  const auth = await getAuthedClient();
  if (!auth) return { ok: false, error: "Please log in again." };
  if (!uuidPattern.test(id)) return { ok: false, error: "Invalid entry." };

  const { data, error } = await auth.supabase
    .from("wallet_entries")
    .delete()
    .eq("id", id)
    .select("id");

  if (error || !data || data.length === 0) {
    return {
      ok: false,
      error: friendlyError(error, "Could not delete wallet entry."),
    };
  }

  revalidateWalletRoutes(walletId);
  refresh();
  return { ok: true, data: undefined };
}
