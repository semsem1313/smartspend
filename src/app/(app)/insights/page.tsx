import type { Metadata } from "next";
import { Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export const metadata: Metadata = {
  title: "AI Insights — SmartSpend",
};

export default function InsightsPage() {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            AI Insights
          </h1>
          <p className="text-sm text-slate-500">
            Ask natural-language questions about your spending habits.
          </p>
        </div>
        <Badge variant="outline" className="w-fit">
          Coming in Phase 5
        </Badge>
      </div>

      <Card className="border-dashed border-slate-300 bg-white">
        <CardHeader className="items-center text-center">
          <div className="mb-2 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <Sparkles className="h-6 w-6" />
          </div>
          <CardTitle>Gemini AI Insights arrive in Phase 5</CardTitle>
          <CardDescription className="max-w-md">
            Ask questions like &ldquo;Am I overspending on food?&rdquo; or
            &ldquo;How much did I spend via UPI last month?&rdquo; grounded in
            your real transaction data.
          </CardDescription>
        </CardHeader>
        <CardContent />
      </Card>
    </div>
  );
}
