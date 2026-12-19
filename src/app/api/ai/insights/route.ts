import { NextResponse } from "next/server";
import { z } from "zod";
import { GEMINI_QA_MODEL, getGeminiClient } from "@/lib/ai/gemini";
import {
  computeMonthlyBudgetSummary,
  type MonthlyBudgetSummary,
} from "@/lib/finance/budget-engine";
import {
  generateBankInsights,
  generateConsolidatedInsights,
  generateWalletInsights,
} from "@/lib/finance/insights-engine";
import { getFinanceData } from "@/lib/finance/queries";
import {
  computeFinancialReport,
  type FinancialReport,
} from "@/lib/finance/reports-engine";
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
  previousInteractionId: z.string().trim().min(1).max(200).optional(),
});

function buildSuggestedFollowUps(params: {
  scope: "wallet" | "bank" | "consolidated";
  report: FinancialReport;
  budgetSummary: MonthlyBudgetSummary | null;
}): string[] {
  const { scope, report, budgetSummary } = params;
  const topCat = report.categoryBreakdown[0]?.name;

  if (scope === "wallet") {
    const prompts: string[] = [];
    if (topCat) prompts.push(`How much did I spend on ${topCat} this month?`);
    prompts.push("Which payment mode do I use most for wallet spends?");
    prompts.push("How can I cut ₹100+ from my weekly wallet spending?");
    return prompts.slice(0, 3);
  }

  if (scope === "bank") {
    const prompts: string[] = [];
    prompts.push("Can my bank balance cover upcoming recurring payments?");
    if (topCat) prompts.push(`Break down my ${topCat} bank spending.`);
    prompts.push("What is my biggest recurring payment right now?");
    return prompts.slice(0, 3);
  }

  const prompts: string[] = [];
  if (budgetSummary && budgetSummary.alerts.length > 0) {
    prompts.push("Which monthly category budgets need attention right now?");
  } else {
    prompts.push("How am I tracking against my monthly category budgets?");
  }
  if (topCat) prompts.push(`What is my top spending category this month?`);
  prompts.push("What is my savings rate excluding wallet transfers?");
  return prompts.slice(0, 3);
}

function buildFallbackAnswer(params: {
  scope: "wallet" | "bank" | "consolidated";
  question: string;
  walletFacts: string[];
  bankFacts: string[];
  insightsText: string[];
  report: FinancialReport;
  budgetSummary: MonthlyBudgetSummary | null;
  monthSavingsRate: number;
}): string {
  const {
    scope,
    question,
    walletFacts,
    bankFacts,
    insightsText,
    report,
    budgetSummary,
    monthSavingsRate,
  } = params;
  const q = question.toLowerCase();

  // Budget / alert intent
  if (/budget|limit|alert|threshold|over\s*budget|cap/.test(q)) {
    if (!budgetSummary || budgetSummary.items.length === 0) {
      return "You don't have any monthly category budgets set yet. Head to Monthly Budgets (/budgets) to set ₹ limits and 80%/100% alerts.";
    }
    const relevantItems =
      scope === "wallet"
        ? budgetSummary.items.filter((i) => i.walletNetSpent > 0)
        : scope === "bank"
          ? budgetSummary.items.filter((i) => i.bankNetSpent > 0)
          : budgetSummary.items;

    const list = relevantItems.length > 0 ? relevantItems : budgetSummary.items;
    const alertItems = list.filter((i) => i.status !== "healthy");
    if (alertItems.length > 0) {
      return [
        `You have ${alertItems.length} category budget ${alertItems.length === 1 ? "alert" : "alerts"} this month (${budgetSummary.exceededCount} exceeded, ${budgetSummary.warningCount} near limit):`,
        ...alertItems
          .slice(0, 4)
          .map(
            (i) =>
              `• ${i.categoryName}: ${formatINR(i.netSpent)} of ${formatINR(i.limitAmount)} (${i.utilizationPct}%)`
          ),
      ].join("\n");
    }
    return `All ${budgetSummary.items.length} monthly budgets are currently on track (${formatINR(budgetSummary.totalSpentInBudgeted)} of ${formatINR(budgetSummary.totalBudgeted)} used, ${budgetSummary.overallUtilizationPct}%).`;
  }

  // Payment method intent
  if (/upi|cash|card|payment\s*(mode|method)|how\s*(do|did)\s*i\s*pay/.test(q)) {
    const activeMethods = report.paymentMethodBreakdown.filter(
      (m) => m.amount > 0
    );
    if (activeMethods.length === 0) {
      return "No expense transactions are recorded in this scope for the current month yet.";
    }
    return [
      `This month's payment mode breakdown (${report.range.label}):`,
      ...activeMethods.map(
        (m) =>
          `• ${m.method}: ${formatINR(m.amount)} (${m.percentage}%, ${m.count} ${m.count === 1 ? "txn" : "txns"})`
      ),
    ].join("\n");
  }

  // Top category intent
  if (/top\s*categor|most\s*on|biggest\s*categor|where.*spend|breakdown/.test(q)) {
    const topCats = report.categoryBreakdown.slice(0, 4);
    if (topCats.length === 0) {
      return "No categorized expenses are recorded in this scope for the current month yet.";
    }
    return [
      `Top spending categories for ${report.range.label} (${formatINR(report.kpis.netExpenses)} net):`,
      ...topCats.map(
        (c) =>
          `• ${c.name}: ${formatINR(c.amount)} (${c.percentage}%, ${c.count} ${c.count === 1 ? "expense" : "expenses"})`
      ),
    ].join("\n");
  }

  // Savings rate intent (consolidated / bank)
  if (scope !== "wallet" && /savings?\s*rate|how\s*much.*save[d]?/.test(q)) {
    return `This month (${report.range.label}), your net savings are ${formatINR(report.kpis.netSavings)} (${monthSavingsRate}% savings rate), with ${formatINR(report.kpis.totalIncome)} income and ${formatINR(report.kpis.netExpenses)} true expenses (internal wallet transfers excluded).`;
  }

  if (scope === "wallet") {
    const header = walletFacts.length
      ? walletFacts.join(" ")
      : "You have no active wallet activity yet.";
    if (/save|cut|reduce/.test(q)) {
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
  const currentMonth = today.slice(0, 7);
  const { scope, question, walletId, previousInteractionId } = parsed.data;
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

  const sourceFilter =
    scope === "bank"
      ? "bank"
      : scope === "wallet"
        ? walletId
          ? (`wallet:${walletId}` as const)
          : "wallet"
        : "all";

  const report = computeFinancialReport({
    transactions: finance.transactions,
    categories: finance.categories,
    wallets: finance.wallets,
    walletEntries: finance.walletEntries,
    primaryBank: finance.primaryBank,
    today,
    preset: "this_month",
    sourceFilter,
  });

  const budgetSummary = finance.budgetsTableReady
    ? computeMonthlyBudgetSummary({
        budgets: finance.budgets,
        categories: finance.categories,
        transactions: finance.transactions,
        month: currentMonth,
        today,
      })
    : null;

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

  const topCategoriesText =
    report.categoryBreakdown
      .slice(0, 5)
      .map((c) => `${c.name}: ${formatINR(c.amount)} (${c.percentage}%)`)
      .join(" | ") || "None";

  const paymentModesText =
    report.paymentMethodBreakdown
      .filter((m) => m.amount > 0)
      .map((m) => `${m.method}: ${formatINR(m.amount)} (${m.percentage}%)`)
      .join(" | ") || "None";

  const suggestedFollowUps = buildSuggestedFollowUps({
    scope,
    report,
    budgetSummary,
  });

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
          `${t.date} | ${t.type} | ${formatINR(t.amount)} | ${t.payment_method} | ${t.note ?? "No note"}`
      );
    const walletBudgets = budgetSummary
      ? budgetSummary.items
          .filter((i) => i.walletNetSpent > 0)
          .map(
            (i) =>
              `${i.categoryName}: ${formatINR(i.walletNetSpent)} from wallets (total category ${formatINR(i.netSpent)} / ${formatINR(i.limitAmount)}, ${i.utilizationPct}% ${i.status})`
          )
          .join(" | ")
      : "";

    scopedContext = [
      "SCOPE: WALLET SPENDING ONLY. Do NOT mention bank recurring bills or subscriptions.",
      `Wallets: ${walletFacts.join(" | ") || "None"}`,
      `This month top wallet categories: ${topCategoriesText}`,
      `This month payment modes: ${paymentModesText}`,
      walletBudgets ? `Related category budgets: ${walletBudgets}` : "",
      `Wallet insights: ${scopedInsightMessages.join(" | ")}`,
      `Recent wallet transactions:\n${walletTxns.join("\n") || "None"}`,
    ]
      .filter(Boolean)
      .join("\n\n");
  } else if (scope === "bank") {
    scopedInsightMessages = bankInsights.map((i) => i.message);
    const bankTxns = finance.transactions
      .filter((t) => t.spending_source === "bank")
      .slice(0, 40)
      .map(
        (t) =>
          `${t.date} | ${t.type}${t.is_recurring ? ` (recurring ${t.recurrence})` : ""} | ${formatINR(t.amount)} | ${t.payment_method} | ${t.note ?? "No note"}`
      );
    const bankBudgets = budgetSummary
      ? budgetSummary.items
          .filter((i) => i.bankNetSpent > 0)
          .map(
            (i) =>
              `${i.categoryName}: ${formatINR(i.bankNetSpent)} from bank (total category ${formatINR(i.netSpent)} / ${formatINR(i.limitAmount)}, ${i.utilizationPct}% ${i.status})`
          )
          .join(" | ")
      : "";

    scopedContext = [
      "SCOPE: PRIMARY BANK & RECURRING PAYMENTS ONLY. Do NOT mix everyday wallet microtransactions into bank insights.",
      `Bank summary: ${bankFacts.join(" ")}`,
      `This month top bank categories: ${topCategoriesText}`,
      `This month bank payment modes: ${paymentModesText}`,
      bankBudgets ? `Related category budgets: ${bankBudgets}` : "",
      `Bank insights: ${scopedInsightMessages.join(" | ")}`,
      `Recent bank transactions:\n${bankTxns.join("\n") || "None"}`,
    ]
      .filter(Boolean)
      .join("\n\n");
  } else {
    scopedInsightMessages = consolidatedInsights.map((i) => i.message);
    const allBudgetsText = budgetSummary
      ? budgetSummary.items.length > 0
        ? budgetSummary.items
            .map(
              (i) =>
                `${i.categoryName}: ${formatINR(i.netSpent)} / ${formatINR(i.limitAmount)} (${i.utilizationPct}%, ${i.status})`
            )
            .join(" | ")
        : "No monthly budgets configured yet."
      : "Budgets migration not applied yet.";
    const activeAlertsText =
      budgetSummary && budgetSummary.alerts.length > 0
        ? budgetSummary.alerts.map((a) => a.message).join(" | ")
        : "No active threshold alerts.";

    scopedContext = [
      "SCOPE: CONSOLIDATED OVERVIEW. Wallet allocations are internal transfers, NEVER expenses. Initial bank balance is starting funds, NOT monthly income.",
      `${bankLabel} balance: ${formatINR(summary.bankBalance)}, Total wallet balance: ${formatINR(summary.totalWalletBalance)}, Total actual funds: ${formatINR(summary.totalActualFunds)}, Net allocated to wallets: ${formatINR(summary.netAllocatedToWallets)}.`,
      `Consolidated income: ${formatINR(summary.consolidatedIncome)}, Bank net expenses: ${formatINR(summary.bankNetExpenses)}, Wallet net expenses: ${formatINR(summary.walletNetExpenses)}, Total true expenses: ${formatINR(summary.consolidatedNetExpenses)}.`,
      `This month (${report.range.label}) savings rate: ${summary.monthSavingsRate}%. Top categories: ${topCategoriesText}. Payment modes: ${paymentModesText}.`,
      `Monthly category budgets: ${allBudgetsText}`,
      `Active budget alerts: ${activeAlertsText}`,
      `Insights: ${scopedInsightMessages.join(" | ")}`,
    ].join("\n\n");
  }

  const systemInstruction =
    "You are SmartSpend's personal finance assistant for an Indian college student. Always format currency in INR (₹). Strictly respect the SCOPE provided in the context and cite ONLY exact pre-computed figures from the context—never invent amounts or mix wallet microtransactions with bank recurring payments unless SCOPE is CONSOLIDATED. Keep answers concise, clear, and actionable (2-4 sentences or short bullets).";

  const ai = getGeminiClient();
  if (ai) {
    try {
      const interaction = await ai.interactions.create({
        model: GEMINI_QA_MODEL,
        store: true,
        previous_interaction_id: previousInteractionId,
        system_instruction: systemInstruction,
        input: `Fresh financial snapshot:\n${scopedContext}\n\nUser question: ${question}`,
      });

      const answer = interaction.output_text?.trim();
      if (answer) {
        return NextResponse.json({
          answer,
          source: "gemini",
          model: GEMINI_QA_MODEL,
          interactionId: interaction.id ?? null,
          suggestedFollowUps,
        });
      }
    } catch {
      // Fall through cleanly to grounded deterministic answer
    }
  }

  const fallback = buildFallbackAnswer({
    scope,
    question,
    walletFacts,
    bankFacts,
    insightsText: scopedInsightMessages,
    report,
    budgetSummary,
    monthSavingsRate: summary.monthSavingsRate,
  });

  return NextResponse.json({
    answer: fallback,
    source: "analytics",
    interactionId: null,
    suggestedFollowUps,
  });
}
