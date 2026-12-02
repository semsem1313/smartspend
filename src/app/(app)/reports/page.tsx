import type { Metadata } from "next";
import { BarChart3 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Reports — SmartSpend",
};

export default function ReportsPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Reports &amp; Analytics
          </h1>
          <p className="text-sm text-slate-500">
            Explore monthly trends and category breakdowns.
          </p>
        </div>
        <Badge variant="outline" className="w-fit">
          Coming in Phase 3
        </Badge>
      </div>

      <Card className="border-dashed border-slate-300 bg-white">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <BarChart3 className="h-6 w-6" />
          </div>
          <CardTitle>Visual Reports arrive in Phase 3</CardTitle>
          <CardDescription className="max-w-md">
            Interactive Bar, Pie, and Line charts powered by real PostgreSQL
            aggregations and custom date-range filters.
          </CardDescription>
        </CardHeader>
        <CardContent />
      </Card>
    </div>
  );
}
