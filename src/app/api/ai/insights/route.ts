import { NextResponse } from "next/server";
import { z } from "zod";
import { getFinanceData } from "@/lib/finance/queries";
import {
  generateBankInsights,
  generateConsolidatedInsights,
  generateWalletInsights,
} from "@/lib/finance/insights-engine";
import {
  computeConsolidatedSummary,
  computeWalletMetrics,
} from "@/lib/finance/wallet-engine";
import { formatINR, todayISODate } from "@/lib/format";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createClient } from "@/lib/supabase/server";

const requestSchema = z.object({
  question: z.string().trim().min(2).max(400),
  scope: z.enum(["wallet", "bank", "consolidated"]),
  walletId: z.uuid().optional(),
});

function buildFallbackAnswer(params: {
  scope: "wallet" | "bank" | "consolidated";
  question: string;
  walletFacts: string[];
  bankFacts: string[];
  insightsText: string[];
}): string {
  const { scope, question, walletFacts, bankFacts, insightsText } = params;
  const q = question.toLowerCase();

  if (scope === "wallet") {
    const header = walletFacts.length
      ? walletFacts.join(" ")
      : "You have no active wallet activity yet.";
    if (q.includes("save") || q.includes("cut") || q.includes("reduce")) {
      const tip =
        insightsText.find((t) => /save|micro|higher/i.test(t)) ?? insightsText[0];
      return tip ? `${header}\n\n${tip}` : header;
    }
    return insightsText.length
      ? `${header}\n\nKey wallet observations:\n• ${insightsText.slice(0, 3).join("\n• ")}`
      : header;
  }

  if (scope === "bank") {
    const header = bankFacts.length
      ? bankFacts.join(" ")
      : "No primary bank or recurring transactions are logged yet.";
    return insightsText.length
      ? `${header}\n\nKey bank & recurring observations:\n• ${insightsText.slice(0, 3).join("\n• ")}`
      : header;
  }

  const combinedHeader = [...walletFacts, ...bankFacts].join(" ");
  return insightsText.length
    ? `${combinedHeader}\n\nConsolidated overview:\n• ${insightsText.slice(0, 3).join("\n• ")}`
    : combinedHeader;
}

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
      { error: "Complete the database migrations before querying insights." },
      { status: 400 }
    );
  }

  const today = todayISODate();
  const { scope, question, walletId } = parsed.data;
  const activeWallets = finance.wallets.filter((w) => !w.archived_at);
  const targetWallets = walletId
    ? activeWallets.filter((w) => w.id === walletId)
    : activeWallets;

  const walletMetrics = targetWallets.map((w) =>
    computeWalletMetrics(w, finance.walletEntries, finance.transactions, today)
  );
  const summary = computeConsolidatedSummary(
    finance.wallets,
    finance.walletEntries,
    finance.transactions,
    today,
    finance.primaryBank
  );

  const walletInsights = generateWalletInsights(
    walletMetrics,
    finance.transactions,
    finance.categories,
    today
  );
  const bankInsights = generateBankInsights(
    finance.transactions,
    finance.categories,
    summary,
    finance.primaryBank
  );
  const consolidatedInsights = generateConsolidatedInsights(
    summary,
    walletMetrics,
    finance.primaryBank
  );

  const bankLabel = finance.primaryBank?.name ?? "Primary Bank";
  const walletFacts = walletMetrics.map(
    (m) =>
      `Wallet "${m.wallet.name}" (${m.wallet.budget_period}): available ${formatINR(m.periodAvailableBalance)}, spent ${formatINR(m.periodNetSpent)} / limit ${formatINR(m.spendingLimit)} (${m.utilizationPct}%), avg ${formatINR(m.avgDailySpend)}/day.`
  );
  const bankFacts = [
    `${bankLabel} available balance: ${formatINR(summary.bankBalance)} (opening balance ${formatINR(summary.initialBankBalance)}).`,
    `Total bank income received: ${formatINR(summary.bankIncome)}.`,
    `Bank net expenses: ${formatINR(summary.bankNetExpenses)}.`,
    `Monthly recurring bank payments (${summary.upcomingRecurringBankPayments.length} items): ${formatINR(summary.monthlyRecurringBankTotal)}/mo.`,
  ];

  // Build strict source-scoped grounding payload
  let scopedContext = "";
  let scopedInsightMessages: string[] = [];

  if (scope === "wallet") {
    scopedInsightMessages = walletInsights.map((i) => i.message);
    const walletTxns = finance.transactions
      .filter(
        (t) =>
          t.spending_source === "wallet" &&
          (!walletId || t.wallet_id === walletId)
      )
      .slice(0, 40)
      .map(
        (t) =>
          `${t.date} | ${t.type} | ${formatINR(t.amount)} | ${t.note ?? "No note"}`
      );
    scopedContext = [
      "SCOPE: WALLET SPENDING ONLY. Do NOT mention bank recurring bills or subscriptions.",
      `Wallets: ${walletFacts.join(" | ") || "None"}`,
      `Wallet insights: ${scopedInsightMessages.join(" | ")}`,
      `Recent wallet transactions:\n${walletTxns.join("\n") || "None"}`,
    ].join("\n\n");
  } else if (scope === "bank") {
    scopedInsightMessages = bankInsights.map((i) => i.message);
    const bankTxns = finance.transactions
      .filter((t) => t.spending_source === "bank")
      .slice(0, 40)
      .map(
        (t) =>
          `${t.date} | ${t.type}${t.is_recurring ? ` (recurring ${t.recurrence})` : ""} | ${formatINR(t.amount)} | ${t.note ?? "No note"}`
      );
    scopedContext = [
      "SCOPE: PRIMARY BANK & RECURRING PAYMENTS ONLY. Do NOT mix everyday wallet microtransactions into bank insights.",
      `Bank summary: ${bankFacts.join(" ")}`,
      `Bank insights: ${scopedInsightMessages.join(" | ")}`,
      `Recent bank transactions:\n${bankTxns.join("\n") || "None"}`,
    ].join("\n\n");
  } else {
    scopedInsightMessages = consolidatedInsights.map((i) => i.message);
    scopedContext = [
      "SCOPE: CONSOLIDATED OVERVIEW. Wallet allocations are internal transfers, NEVER expenses. Initial bank balance is starting funds, NOT monthly income.",
      `${bankLabel} balance: ${formatINR(summary.bankBalance)}, Total wallet balance: ${formatINR(summary.totalWalletBalance)}, Total actual funds: ${formatINR(summary.totalActualFunds)}, Net allocated to wallets: ${formatINR(summary.netAllocatedToWallets)}.`,
      `Consolidated income: ${formatINR(summary.consolidatedIncome)}, Bank net expenses: ${formatINR(summary.bankNetExpenses)}, Wallet net expenses: ${formatINR(summary.walletNetExpenses)}, Total true expenses: ${formatINR(summary.consolidatedNetExpenses)}.`,
      `This month savings rate: ${summary.monthSavingsRate}%.`,
      `Insights: ${scopedInsightMessages.join(" | ")}`,
    ].join("\n\n");
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (apiKey) {
    try {
      const geminiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                role: "user",
                parts: [
                  {
                    text: `You are SmartSpend's personal finance assistant for an Indian college student. Use INR (₹). Strictly respect the SCOPE below and use ONLY the exact pre-computed figures provided — never invent amounts or mix wallet microtransactions with bank recurring payments unless SCOPE is CONSOLIDATED.\n\n${scopedContext}\n\nUser question: ${question}\n\nAnswer concisely in 2-4 helpful sentences.`,
                  },
                ],
              },
            ],
          }),
        }
      );

      if (geminiRes.ok) {
        const json = (await geminiRes.json()) as {
          candidates?: Array<{
            content?: { parts?: Array<{ text?: string }> };
          }>;
        };
        const answer = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim();
        if (answer) {
          return NextResponse.json({ answer, source: "gemini" });
        }
      }
    } catch {
      // Fall through to grounded deterministic answer
    }
  }

  const fallback = buildFallbackAnswer({
    scope,
    question,
    walletFacts,
    bankFacts,
    insightsText: scopedInsightMessages,
  });

  return NextResponse.json({ answer: fallback, source: "analytics" });
}
