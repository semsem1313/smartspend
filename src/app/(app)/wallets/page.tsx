import { Suspense } from "react";
import type { Metadata } from "next";
import { MigrationNotice } from "@/components/finance/migration-notice";
import { WalletsManager } from "@/components/wallets/wallets-manager";
import { getFinanceData } from "@/lib/finance/queries";

export const metadata: Metadata = {
  title: "Spending Wallets — SmartSpend",
};

async function WalletsData() {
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
    <WalletsManager
      wallets={result.wallets}
      walletEntries={result.walletEntries}
      transactions={result.transactions}
      categories={result.categories}
    />
  );
}

function WalletsSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading wallets">
      <div className="h-10 w-44 animate-pulse rounded-lg bg-slate-200/70" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-24 animate-pulse rounded-xl bg-slate-200/70"
          />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        {[0, 1].map((i) => (
          <div
            key={i}
            className="h-64 animate-pulse rounded-xl bg-slate-200/60"
          />
        ))}
      </div>
    </div>
  );
}

export default function WalletsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Spending Wallets
        </h1>
        <p className="text-sm text-slate-500">
          Allocate a fixed amount for everyday spends while keeping recurring
          bills on your Primary Bank.
        </p>
      </div>

      <Suspense fallback={<WalletsSkeleton />}>
        <WalletsData />
      </Suspense>
    </div>
  );
}
