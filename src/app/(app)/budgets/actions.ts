"use server";

import { refresh, revalidatePath } from "next/cache";
import {
  categoryBudgetInputSchema,
  copyMonthBudgetsSchema,
  type CategoryBudgetInput,
  type CopyMonthBudgetsInput,
} from "@/lib/finance/schemas";
import {
  CATEGORY_BUDGET_COLUMNS,
  normalizeCategoryBudget,
  type ActionResult,
  type CategoryBudget,
} from "@/lib/finance/types";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

type DbError = { code?: string; message: string } | null;

function friendlyError(error: DbError, fallback: string): string {
  if (!error) return fallback;
  if (error.code === "42P01" || error.code === "PGRST205") {
    return "Run the Phase 4 Category Budgets SQL migration in Supabase first.";
  }
  if (error.code === "42501") {
    return "You don't have permission to modify this budget.";
  }
  if (error.code === "23505") {
    return "A budget for this category already exists in this month.";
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

function revalidateBudgetRoutes() {
  revalidatePath("/budgets");
  revalidatePath("/dashboard");
  revalidatePath("/reports");
  revalidatePath("/insights");
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function upsertCategoryBudget(
  input: CategoryBudgetInput
): Promise<ActionResult<CategoryBudget>> {
  const auth = await getAuthedClient();
  if (!auth) return { ok: false, error: "Please log in again." };

  const parsed = categoryBudgetInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid budget details.",
    };
  }

  const { data: categoryRow, error: catErr } = await auth.supabase
    .from("categories")
    .select("id, type")
    .eq("id", parsed.data.categoryId)
    .maybeSingle();

  if (catErr) {
    return {
      ok: false,
      error: friendlyError(catErr, "Could not verify expense category."),
    };
  }

  if (!categoryRow || categoryRow.type !== "expense") {
    return {
      ok: false,
      error: "Monthly budgets can only be set for expense categories.",
    };
  }

  const { data, error } = await auth.supabase
    .from("category_budgets")
    .upsert(
      {
        user_id: auth.user.id,
        category_id: parsed.data.categoryId,
        month: parsed.data.month,
        amount: parsed.data.amount,
        alert_threshold_pct: parsed.data.alertThresholdPct,
      },
      { onConflict: "user_id,category_id,month" }
    )
    .select(CATEGORY_BUDGET_COLUMNS)
    .single();

  if (error || !data) {
    return {
      ok: false,
      error: friendlyError(error, "Could not save this monthly budget."),
    };
  }

  revalidateBudgetRoutes();
  refresh();
  return {
    ok: true,
    data: normalizeCategoryBudget(data as Record<string, unknown>),
  };
}

export async function deleteCategoryBudget(
  id: string
): Promise<ActionResult<{ id: string }>> {
  const auth = await getAuthedClient();
  if (!auth) return { ok: false, error: "Please log in again." };
  if (!uuidPattern.test(id)) return { ok: false, error: "Invalid budget." };

  const { data, error } = await auth.supabase
    .from("category_budgets")
    .delete()
    .eq("id", id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    return {
      ok: false,
      error: friendlyError(error, "Could not delete this budget."),
    };
  }

  revalidateBudgetRoutes();
  refresh();
  return { ok: true, data: { id } };
}

export async function copyPreviousMonthBudgets(
  input: CopyMonthBudgetsInput
): Promise<ActionResult<{ copiedCount: number; skippedCount: number }>> {
  const auth = await getAuthedClient();
  if (!auth) return { ok: false, error: "Please log in again." };

  const parsed = copyMonthBudgetsSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Invalid month range.",
    };
  }

  const [sourceRes, targetRes] = await Promise.all([
    auth.supabase
      .from("category_budgets")
      .select("category_id, amount, alert_threshold_pct")
      .eq("month", parsed.data.sourceMonth),
    auth.supabase
      .from("category_budgets")
      .select("category_id")
      .eq("month", parsed.data.targetMonth),
  ]);

  if (sourceRes.error) {
    return {
      ok: false,
      error: friendlyError(
        sourceRes.error,
        "Could not load previous month budgets."
      ),
    };
  }

  if (targetRes.error) {
    return {
      ok: false,
      error: friendlyError(
        targetRes.error,
        "Could not inspect current month budgets."
      ),
    };
  }

  const sourceRows = sourceRes.data ?? [];
  if (sourceRows.length === 0) {
    return {
      ok: false,
      error: "No budgets found in the previous month to copy.",
    };
  }

  const existingCategoryIds = new Set(
    (targetRes.data ?? []).map((row) => String(row.category_id))
  );

  const rowsToInsert = sourceRows
    .filter((row) => !existingCategoryIds.has(String(row.category_id)))
    .map((row) => ({
      user_id: auth.user.id,
      category_id: String(row.category_id),
      month: parsed.data.targetMonth,
      amount: Number(row.amount),
      alert_threshold_pct: Number(row.alert_threshold_pct ?? 80),
    }));

  const skippedCount = sourceRows.length - rowsToInsert.length;

  if (rowsToInsert.length === 0) {
    return { ok: true, data: { copiedCount: 0, skippedCount } };
  }

  const { error: insertError } = await auth.supabase
    .from("category_budgets")
    .insert(rowsToInsert);

  if (insertError) {
    return {
      ok: false,
      error: friendlyError(insertError, "Could not copy previous budgets."),
    };
  }

  revalidateBudgetRoutes();
  refresh();
  return {
    ok: true,
    data: { copiedCount: rowsToInsert.length, skippedCount },
  };
}
