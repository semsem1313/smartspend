import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  BANK_ACCOUNT_COLUMNS,
  CATEGORY_BUDGET_COLUMNS,
  CATEGORY_COLUMNS,
  TRANSACTION_COLUMNS,
  WALLET_COLUMNS,
  WALLET_ENTRY_COLUMNS,
  normalizeBankAccount,
  normalizeCategoryBudget,
  normalizeTransaction,
  normalizeWallet,
  normalizeWalletEntry,
  type BankAccount,
  type Category,
  type CategoryBudget,
  type Transaction,
  type Wallet,
  type WalletEntry,
} from "./types";

export type FinanceData =
  | {
      status: "ok";
      primaryBank: BankAccount | null;
      categories: Category[];
      transactions: Transaction[];
      wallets: Wallet[];
      walletEntries: WalletEntry[];
      budgets: CategoryBudget[];
      budgetsTableReady: boolean;
    }
  | { status: "schema-missing" }
  | { status: "wallets-migration-missing" }
  | { status: "bank-migration-missing" }
  | { status: "error"; message: string };

function isMissingTableOrColumn(code: string | undefined): boolean {
  return (
    code === "42P01" ||
    code === "PGRST205" ||
    code === "42703" ||
    code === "PGRST204"
  );
}

export async function getFinanceData(): Promise<FinanceData> {
  await connection();
  const supabase = await createClient();

  const [
    bankResult,
    categoriesResult,
    transactionsResult,
    walletsResult,
    entriesResult,
    budgetsResult,
  ] = await Promise.all([
    supabase
      .from("bank_accounts")
      .select(BANK_ACCOUNT_COLUMNS)
      .eq("is_primary", true)
      .maybeSingle(),
    supabase
      .from("categories")
      .select(CATEGORY_COLUMNS)
      .order("type", { ascending: true })
      .order("name", { ascending: true }),
    supabase
      .from("transactions")
      .select(TRANSACTION_COLUMNS)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(2000),
    supabase
      .from("wallets")
      .select(WALLET_COLUMNS)
      .order("archived_at", { ascending: true, nullsFirst: true })
      .order("created_at", { ascending: false }),
    supabase
      .from("wallet_entries")
      .select(WALLET_ENTRY_COLUMNS)
      .order("date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(2000),
    supabase
      .from("category_budgets")
      .select(CATEGORY_BUDGET_COLUMNS)
      .order("month", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(500),
  ]);

  if (categoriesResult.error) {
    if (isMissingTableOrColumn(categoriesResult.error.code)) {
      return { status: "schema-missing" };
    }
    return { status: "error", message: categoriesResult.error.message };
  }

  if (transactionsResult.error) {
    if (isMissingTableOrColumn(transactionsResult.error.code)) {
      const msg = transactionsResult.error.message.toLowerCase();
      if (msg.includes("spending_source") || msg.includes("wallet_id")) {
        return { status: "wallets-migration-missing" };
      }
      return { status: "schema-missing" };
    }
    return { status: "error", message: transactionsResult.error.message };
  }

  const walletError = walletsResult.error ?? entriesResult.error;
  if (walletError) {
    if (isMissingTableOrColumn(walletError.code)) {
      return { status: "wallets-migration-missing" };
    }
    return { status: "error", message: walletError.message };
  }

  if (bankResult.error) {
    if (isMissingTableOrColumn(bankResult.error.code)) {
      return { status: "bank-migration-missing" };
    }
    return { status: "error", message: bankResult.error.message };
  }

  let budgetsTableReady = true;
  let budgets: CategoryBudget[] = [];
  if (budgetsResult.error) {
    if (isMissingTableOrColumn(budgetsResult.error.code)) {
      budgetsTableReady = false;
    } else {
      return { status: "error", message: budgetsResult.error.message };
    }
  } else {
    budgets = (budgetsResult.data ?? []).map((row) =>
      normalizeCategoryBudget(row as Record<string, unknown>)
    );
  }

  return {
    status: "ok",
    primaryBank: bankResult.data
      ? normalizeBankAccount(bankResult.data as Record<string, unknown>)
      : null,
    categories: (categoriesResult.data ?? []) as Category[],
    transactions: (transactionsResult.data ?? []).map((row) =>
      normalizeTransaction(row as Record<string, unknown>)
    ),
    wallets: (walletsResult.data ?? []).map((row) =>
      normalizeWallet(row as Record<string, unknown>)
    ),
    walletEntries: (entriesResult.data ?? []).map((row) =>
      normalizeWalletEntry(row as Record<string, unknown>)
    ),
    budgets,
    budgetsTableReady,
  };
}
