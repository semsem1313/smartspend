import { DatabaseZap } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface MigrationNoticeProps {
  status:
    | "schema-missing"
    | "wallets-migration-missing"
    | "bank-migration-missing"
    | "budgets-migration-missing"
    | "error";
  message?: string;
}

export function MigrationNotice({ status, message }: MigrationNoticeProps) {
  if (status === "error") {
    return (
      <Card className="border-red-200 bg-red-50">
        <CardContent className="py-6 text-sm text-red-700">
          Could not load your financial data: {message}
        </CardContent>
      </Card>
    );
  }

  const filePath =
    status === "schema-missing"
      ? "supabase/migrations/20261202000000_phase2_core_schema.sql"
      : status === "wallets-migration-missing"
        ? "supabase/migrations/20261202000001_phase2b_spending_wallets.sql"
        : status === "bank-migration-missing"
          ? "supabase/migrations/20261204000000_bank_and_wallet.sql"
          : "supabase/migrations/20261210000000_phase4_category_budgets.sql";

  const title =
    status === "schema-missing"
      ? "Database not set up yet"
      : status === "wallets-migration-missing"
        ? "Spending Wallets SQL migration needed"
        : status === "bank-migration-missing"
          ? "Bank & Wallet SQL migration needed"
          : "Monthly Budgets SQL migration needed";

  const description =
    status === "schema-missing"
      ? "Run the core schema SQL file first (followed by the Spending Wallets, Bank & Wallet, and Budgets migrations) in Supabase Dashboard → SQL Editor → New query, then refresh this page."
      : status === "wallets-migration-missing"
        ? "Your core tables are ready, and now Spending Wallets needs its SQL update. Open Supabase Dashboard → SQL Editor → New query, paste the file below, click Run, and refresh."
        : status === "bank-migration-missing"
          ? "Your existing wallets and transactions are preserved. Run the Bank & Wallet migration below in Supabase Dashboard → SQL Editor → New query, click Run, and refresh."
          : "Your existing accounts, wallets, and transactions are preserved. Run the Phase 4 Category Budgets migration below in Supabase Dashboard → SQL Editor → New query, click Run, and refresh.";

  return (
    <Card className="border-amber-300 bg-amber-50/70">
      <CardHeader>
        <div className="flex items-center gap-2">
          <DatabaseZap className="h-5 w-5 text-amber-600" />
          <CardTitle className="text-base font-semibold text-slate-900">
            {title}
          </CardTitle>
        </div>
        <CardDescription className="space-y-2 text-slate-700">
          <p>{description}</p>
          <p>
            <code className="rounded bg-amber-100 px-1.5 py-0.5 text-xs font-medium text-amber-900">
              {filePath}
            </code>
          </p>
        </CardDescription>
      </CardHeader>
    </Card>
  );
}
