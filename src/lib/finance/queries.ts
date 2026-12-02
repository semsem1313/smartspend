import "server-only";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import {
  CATEGORY_COLUMNS,
  TRANSACTION_COLUMNS,
  normalizeTransaction,
  type Category,
  type Transaction,
} from "./types";

export type FinanceData =
  | { status: "ok"; categories: Category[]; transactions: Transaction[] }
  | { status: "schema-missing" }
  | { status: "error"; message: string };

export async function getFinanceData(): Promise<FinanceData> {
  await connection();
  const supabase = await createClient();

  const [categoriesResult, transactionsResult] = await Promise.all([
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
      .limit(500),
  ]);

  const error = categoriesResult.error ?? transactionsResult.error;
  if (error) {
    if (error.code === "42P01" || error.code === "PGRST205") {
      return { status: "schema-missing" };
    }
    return { status: "error", message: error.message };
  }

  return {
    status: "ok",
    categories: (categoriesResult.data ?? []) as Category[],
    transactions: (transactionsResult.data ?? []).map((row) =>
      normalizeTransaction(row as Record<string, unknown>)
    ),
  };
}
