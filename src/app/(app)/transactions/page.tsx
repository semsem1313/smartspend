import { Suspense } from "react";
import type { Metadata } from "next";
import { DatabaseZap } from "lucide-react";
import { TransactionsManager } from "@/components/transactions/transactions-manager";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { getFinanceData } from "@/lib/finance/queries";

export const metadata: Metadata = {
  title: "Transactions — SmartSpend",
};

async function TransactionsData() {
  const result = await getFinanceData();

  if (result.status === "schema-missing") {
    return (
      <Card className="border-amber-300 bg-amber-50/60">
        <CardHeader>
          <div className="flex items-center gap-2">
            <DatabaseZap className="h-5 w-5 text-amber-600" />
            <CardTitle className="text-base font-semibold text-slate-900">
              Database not set up yet
            </CardTitle>
          </div>
          <CardDescription className="text-slate-700">
            Open your Supabase project → <strong>SQL Editor</strong> → New
            query, paste the contents of{" "}
            <code className="rounded bg-amber-100 px-1 py-0.5 text-xs">
              supabase/migrations/20261202000000_phase2_core_schema.sql
            </code>{" "}
            and click <strong>Run</strong>. Then refresh this page.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (result.status === "error") {
    return (
      <Card className="border-red-200 bg-red-50">
        <CardContent className="py-6 text-sm text-red-700">
          Could not load your transactions: {result.message}
        </CardContent>
      </Card>
    );
  }

  return (
    <TransactionsManager
      initialTransactions={result.transactions}
      categories={result.categories}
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
          Log and manage your daily UPI, cash, and card activity.
        </p>
      </div>

      <Suspense fallback={<TransactionsSkeleton />}>
        <TransactionsData />
      </Suspense>
    </div>
  );
}
