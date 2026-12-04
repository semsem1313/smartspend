import { Suspense } from "react";
import type { Metadata } from "next";
import { MigrationNotice } from "@/components/finance/migration-notice";
import { TransactionsManager } from "@/components/transactions/transactions-manager";
import { getFinanceData } from "@/lib/finance/queries";

export const metadata: Metadata = {
  title: "Transactions — SmartSpend",
};

async function TransactionsData() {
  const result = await getFinanceData();

  if (result.status !== "ok") {
    return (
      <MigrationNotice
        status={result.status}
        message={result.status === "error" ? result.message : undefined}
      />
    );
  }

  return (
    <TransactionsManager
      primaryBank={result.primaryBank}
      initialTransactions={result.transactions}
      categories={result.categories}
      wallets={result.wallets}
      walletEntries={result.walletEntries}
    />
  );
}

function TransactionsSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading transactions">
      <div className="h-10 w-64 animate-pulse rounded-lg bg-slate-200/70" />
      <div className="grid gap-3 sm:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-[72px] animate-pulse rounded-xl bg-slate-200/70" />
        ))}
      </div>
      <div className="h-16 animate-pulse rounded-xl bg-slate-200/70" />
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="h-16 animate-pulse rounded-xl bg-slate-200/60" />
      ))}
    </div>
  );
}

export default function TransactionsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Transactions
        </h1>
        <p className="text-sm text-slate-500">
          Consolidated log of bank income, wallet spends, refunds, recurring
          bills, and internal wallet transfers.
        </p>
      </div>

      <Suspense fallback={<TransactionsSkeleton />}>
        <TransactionsData />
      </Suspense>
    </div>
  );
}
