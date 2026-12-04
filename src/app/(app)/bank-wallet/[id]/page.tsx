import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { MigrationNotice } from "@/components/finance/migration-notice";
import { WalletDetailView } from "@/components/wallets/wallet-detail-view";
import { getFinanceData } from "@/lib/finance/queries";

export const metadata: Metadata = {
  title: "Wallet Details — SmartSpend",
};

async function BankWalletDetailData({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const result = await getFinanceData();

  if (result.status !== "ok") {
    return (
      <MigrationNotice
        status={result.status}
        message={result.status === "error" ? result.message : undefined}
      />
    );
  }

  if (!result.primaryBank) {
    redirect("/bank-wallet");
  }

  const wallet = result.wallets.find((w) => w.id === id);
  if (!wallet) {
    notFound();
  }

  return (
    <WalletDetailView
      wallet={wallet}
      primaryBank={result.primaryBank}
      allWallets={result.wallets}
      walletEntries={result.walletEntries}
      allTransactions={result.transactions}
      categories={result.categories}
    />
  );
}

export default function BankWalletDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-12 w-64 animate-pulse rounded-lg bg-slate-200/70" />
          <div className="grid gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-xl bg-slate-200/70"
              />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-xl bg-slate-200/60" />
        </div>
      }
    >
      <BankWalletDetailData params={params} />
    </Suspense>
  );
}
