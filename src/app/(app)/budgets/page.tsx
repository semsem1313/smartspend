import { Suspense } from "react";
import type { Metadata } from "next";
import { BudgetsManager } from "@/components/budgets/budgets-manager";
import { MigrationNotice } from "@/components/finance/migration-notice";
import { getFinanceData } from "@/lib/finance/queries";
import { todayISODate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Budgets — SmartSpend",
};

async function BudgetsContent() {
  const result = await getFinanceData();

  if (result.status !== "ok") {
    return (
      <MigrationNotice
        status={result.status}
        message={result.status === "error" ? result.message : undefined}
      />
    );
  }

  if (!result.budgetsTableReady) {
    return <MigrationNotice status="budgets-migration-missing" />;
  }

  const today = todayISODate();

  return (
    <BudgetsManager
      budgets={result.budgets}
      categories={result.categories}
      transactions={result.transactions}
      primaryBankName={result.primaryBank?.name ?? "Primary Bank"}
      initialToday={today}
    />
  );
}

function BudgetsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading budgets">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-8 w-52 animate-pulse rounded-lg bg-slate-200/70" />
          <div className="h-4 w-80 animate-pulse rounded-md bg-slate-200/60" />
        </div>
        <div className="h-9 w-64 animate-pulse rounded-lg bg-slate-200/70" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-xl bg-slate-200/70"
          />
        ))}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-44 animate-pulse rounded-xl bg-slate-200/60"
          />
        ))}
      </div>
    </div>
  );
}

export default function BudgetsPage() {
  return (
    <Suspense fallback={<BudgetsSkeleton />}>
      <BudgetsContent />
    </Suspense>
  );
}
