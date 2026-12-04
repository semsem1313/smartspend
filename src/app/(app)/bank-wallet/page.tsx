import { Suspense } from "react";
import type { Metadata } from "next";
import { BankWalletManager } from "@/components/bank-wallet/bank-wallet-manager";
import { MigrationNotice } from "@/components/finance/migration-notice";
import { getFinanceData } from "@/lib/finance/queries";

export const metadata: Metadata = {
  title: "Bank & Wallet — SmartSpend",
};

async function BankWalletData() {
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
    <BankWalletManager
      primaryBank={result.primaryBank}
      wallets={result.wallets}
      walletEntries={result.walletEntries}
      transactions={result.transactions}
      categories={result.categories}
    />
  );
}

function BankWalletSkeleton() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Loading bank and wallets">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-24 animate-pulse rounded-xl bg-slate-200/70"
          />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-xl bg-slate-200/60" />
      <div className="h-64 animate-pulse rounded-xl bg-slate-200/60" />
    </div>
  );
}

export default function BankWalletPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">
          Bank &amp; Wallet
        </h1>
        <p className="text-sm text-slate-500">
          Manage your primary bank account, record income, and allocate funds
          into virtual spending wallets.
        </p>
      </div>

      <Suspense fallback={<BankWalletSkeleton />}>
        <BankWalletData />
      </Suspense>
    </div>
  );
}
