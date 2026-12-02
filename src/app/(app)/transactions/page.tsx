import type { Metadata } from "next";
import { ArrowLeftRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Transactions — SmartSpend",
};

export default function TransactionsPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Transactions
          </h1>
          <p className="text-sm text-slate-500">
            Log and manage your daily UPI, cash, and card activity.
          </p>
        </div>
        <Badge variant="outline" className="w-fit">
          Coming in Phase 2
        </Badge>
      </div>

      <Card className="border-dashed border-slate-300 bg-white">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <ArrowLeftRight className="h-6 w-6" />
          </div>
          <CardTitle>Transaction Log arrives in Phase 2</CardTitle>
          <CardDescription className="max-w-md">
            Soon you&apos;ll be able to add, edit, and delete income and
            expenses with optimistic UI updates, payment modes (UPI/Cash/Card),
            and custom student categories.
          </CardDescription>
        </CardHeader>
        <CardContent />
      </Card>
    </div>
  );
}
