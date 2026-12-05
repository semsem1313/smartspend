import { Suspense } from "react";
import type { Metadata } from "next";
import { MigrationNotice } from "@/components/finance/migration-notice";
import { ReportsDashboard } from "@/components/reports/reports-dashboard";
import { getFinanceData } from "@/lib/finance/queries";
import { todayISODate } from "@/lib/format";

export const metadata: Metadata = {
  title: "Reports — SmartSpend",
};

async function ReportsContent() {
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

  return (
    <ReportsDashboard
      primaryBank={result.primaryBank}
      categories={result.categories}
      transactions={result.transactions}
      wallets={result.wallets}
      walletEntries={result.walletEntries}
      initialToday={today}
    />
  );
}

function ReportsSkeleton() {
  return (
    <div className="space-y-6" aria-busy="true" aria-label="Loading reports">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="space-y-2">
          <div className="h-8 w-56 animate-pulse rounded-lg bg-slate-200/70" />
          <div className="h-4 w-80 animate-pulse rounded-md bg-slate-200/60" />
        </div>
        <div className="h-9 w-44 animate-pulse rounded-lg bg-slate-200/70" />
      </div>

      <div className="h-16 animate-pulse rounded-xl bg-slate-200/60" />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-xl bg-slate-200/70"
          />
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-80 animate-pulse rounded-xl bg-slate-200/60" />
        <div className="h-80 animate-pulse rounded-xl bg-slate-200/60" />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="h-80 animate-pulse rounded-xl bg-slate-200/60" />
        <div className="h-80 animate-pulse rounded-xl bg-slate-200/60" />
      </div>
    </div>
  );
}

export default function ReportsPage() {
  return (
    <Suspense fallback={<ReportsSkeleton />}>
      <ReportsContent />
    </Suspense>
  );
}
