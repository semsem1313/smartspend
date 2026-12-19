import { NextResponse } from "next/server";
import { z } from "zod";
import { GEMINI_CATEGORIZE_MODEL, getGeminiClient } from "@/lib/ai/gemini";
import {
  parseAndValidateAiCategorization,
  suggestCategoryLocally,
} from "@/lib/finance/category-classifier";
import { getFinanceData } from "@/lib/finance/queries";
import { PAYMENT_METHODS, TRANSACTION_TYPES } from "@/lib/finance/types";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

const requestSchema = z.object({
  note: z.string().trim().min(2, "Enter a short note first.").max(200),
  amount: z.number().positive().max(10_000_000).optional(),
  type: z.enum(TRANSACTION_TYPES).default("expense"),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
});

const categorizationJsonSchema = {
  type: "object",
  properties: {
    categoryId: { type: "string" },
    spendingSource: { type: "string", enum: ["bank", "wallet"] },
    walletId: { type: ["string", "null"] },
    isRecurring: { type: "boolean" },
    confidence: { type: "string", enum: ["high", "medium", "low"] },
    reason: { type: "string" },
  },
  required: ["categoryId", "spendingSource", "isRecurring", "confidence", "reason"],
};

export async function POST(request: Request) {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: "Supabase is not configured." },
      { status: 503 }
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request." },
      { status: 400 }
    );
  }

  const finance = await getFinanceData();
  if (finance.status !== "ok") {
    return NextResponse.json(
      { error: "Complete the database migrations before using AI categorisation." },
      { status: 400 }
    );
  }

  const { note, amount, type, paymentMethod } = parsed.data;
  const effectiveType: "income" | "expense" =
    type === "income" ? "income" : "expense";
  const eligibleCategories = finance.categories.filter(
    (c) => c.type === effectiveType
  );
  const activeWallets = finance.wallets.filter((w) => !w.archived_at);

  const ai = getGeminiClient();
  if (ai && eligibleCategories.length > 0) {
    try {
      const categoryNameById = new Map(
        finance.categories.map((c) => [c.id, c.name])
      );
      const historyExamples = finance.transactions
        .filter((t) => Boolean(t.note?.trim()) && Boolean(t.category_id))
        .slice(0, 20)
        .map((t) => {
          const catName = t.category_id
            ? categoryNameById.get(t.category_id) ?? "Unknown"
            : "Unknown";
          return `- "${t.note}" (${t.type}, ₹${t.amount}, ${t.spending_source}${t.is_recurring ? ", recurring" : ""}) -> ${catName}`;
        });

      const prompt = [
        `Transaction type: ${type}`,
        `Note / Merchant: ${note}`,
        amount ? `Amount: ₹${amount}` : "Amount: not specified",
        paymentMethod ? `Payment mode: ${paymentMethod}` : "",
        "",
        "Allowed categories (choose strictly one categoryId from this list):",
        ...eligibleCategories.map((c) => `- ${c.id}: ${c.name}`),
        "",
        activeWallets.length > 0
          ? [
              "Active spending wallets (optional if spendingSource is \"wallet\"):",
              ...activeWallets.map((w) => `- ${w.id}: ${w.name}`),
            ].join("\n")
          : "Active spending wallets: none (use spendingSource \"bank\" and walletId null).",
        "",
        historyExamples.length > 0
          ? ["Recent user history:", ...historyExamples].join("\n")
          : "",
      ]
        .filter(Boolean)
        .join("\n");

      const interaction = await ai.interactions.create({
        model: GEMINI_CATEGORIZE_MODEL,
        store: false,
        system_instruction:
          "You are SmartSpend's transaction categoriser for an Indian college student using INR (₹). Pick the best matching categoryId strictly from the allowed list. Everyday microtransactions (mess, canteen, snacks, chai, Swiggy/Zomato, local travel) fit \"wallet\" if active wallets exist; recurring bills/subscriptions/rent/tuition/income fit \"bank\". Keep reason concise (under 15 words).",
        input: prompt,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: categorizationJsonSchema,
        },
      });

      const validated = parseAndValidateAiCategorization(
        interaction.output_text,
        {
          categories: finance.categories,
          activeWallets,
          type,
        }
      );

      if (validated) {
        return NextResponse.json({ suggestion: validated });
      }
    } catch {
      // Fall through cleanly to local history/rule classifier
    }
  }

  const local = suggestCategoryLocally({
    note,
    amount: amount ?? Number.NaN,
    type,
    categories: finance.categories,
    historicalTransactions: finance.transactions,
    activeWallets,
  });

  if (!local) {
    return NextResponse.json(
      {
        suggestion: null,
        message:
          "No confident match yet — add a clearer merchant or description and try again.",
      },
      { status: 200 }
    );
  }

  return NextResponse.json({ suggestion: local });
}
