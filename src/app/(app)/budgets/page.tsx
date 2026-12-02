import type { Metadata } from "next";
import { PiggyBank } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Budgets — SmartSpend",
};

export default function BudgetsPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Monthly Budgets
          </h1>
          <p className="text-sm text-slate-500">
            Set category limits and get warned before overspending.
          </p>
        </div>
        <Badge variant="outline" className="w-fit">
          Coming in Phase 4
        </Badge>
      </div>

      <Card className="border-dashed border-slate-300 bg-white">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <PiggyBank className="h-6 w-6" />
          </div>
          <CardTitle>Budget Planner arrives in Phase 4</CardTitle>
          <CardDescription className="max-w-md">
            You&apos;ll set monthly ₹ targets for Food, Travel, Academics, and
            Entertainment with color-coded progress bars and 80%/100% alerts.
          </CardDescription>
        </CardHeader>
        <CardContent />
      </Card>
    </div>
  );
}
