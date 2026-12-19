import { Suspense } from "react";
import type { Metadata } from "next";
import { MigrationNotice } from "@/components/finance/migration-notice";
import { SourceInsightsPanel } from "@/components/insights/source-insights-panel";
import { isGeminiConfigured } from "@/lib/ai/gemini";
import {
  generateBankInsights,
  generateConsolidatedInsights,
  generateWalletInsights,
} from "@/lib/finance/insights-engine";
import { getFinanceData } from "@/lib/finance/queries";
import {
  computeConsolidatedSummary,
  computeWalletMetrics,
} from "@/lib/finance/wallet-engine";
import { todayISODate } from "@/lib/format";

export const metadata: Metadata = {
  title: "AI Insights — SmartSpend",
};

async function InsightsData() {
  const result = await getFinanceData();

  if (result.status !== "ok") {
    return (
      <MigrationNotice
        status={result.status}
        message={result.status === "error" ? result.message : undefined}
      />
    );
  }

  const today = todayISODate();
  const activeWallets = result.wallets.filter((w) => !w.archived_at);
  const walletMetrics = activeWallets.map((w) =>
    computeWalletMetrics(w, result.walletEntries, result.transactions, today)
  );
  const summary = computeConsolidatedSummary(
    result.wallets,
    result.walletEntries,
    result.transactions,
    today,
    result.primaryBank
  );

  const walletInsights = generateWalletInsights(
    walletMetrics,
    result.transactions,
    result.categories,
    today
  );
  const bankInsights = generateBankInsights(
    result.transactions,
    result.categories,
    summary,
    result.primaryBank
  );
  const consolidatedInsights = generateConsolidatedInsights(
    summary,
    walletMetrics,
    result.primaryBank
  );

  return (
    <SourceInsightsPanel
      walletInsights={walletInsights}
      bankInsights={bankInsights}
      consolidatedInsights={consolidatedInsights}
      activeWallets={activeWallets}
      geminiConfigured={isGeminiConfigured()}
    />
  );
}

export default function InsightsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          AI Insights
        </h1>
        <p className="text-sm text-slate-500">
          Separate, source-aware insights for your Spending Wallets and Primary
          Bank recurring payments.
        </p>
      </div>

      <Suspense
        fallback={
          <div className="space-y-4">
            <div className="h-12 w-80 animate-pulse rounded-xl bg-slate-200/70" />
            <div className="h-44 animate-pulse rounded-xl bg-slate-200/70" />
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="h-28 animate-pulse rounded-xl bg-slate-200/60" />
              <div className="h-28 animate-pulse rounded-xl bg-slate-200/60" />
            </div>
          </div>
        }
      >
        <InsightsData />
      </Suspense>
    </div>
  );
}
