import Link from "next/link";
import { AlertTriangle, ArrowRight, Flame } from "lucide-react";
import { CategoryIconBadge } from "@/components/transactions/category-icon-badge";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { BudgetAlertItem } from "@/lib/finance/budget-engine";
import { cn } from "@/lib/utils";

interface BudgetAlertsBannerProps {
  alerts: BudgetAlertItem[];
  showManageLink?: boolean;
}

export function BudgetAlertsBanner({
  alerts,
  showManageLink = false,
}: BudgetAlertsBannerProps) {
  if (alerts.length === 0) return null;

  const exceededCount = alerts.filter((a) => a.level === "exceeded").length;
  const hasExceeded = exceededCount > 0;

  return (
    <Card
      className={cn(
        hasExceeded
          ? "border-rose-200 bg-rose-50/60"
          : "border-amber-200 bg-amber-50/60"
      )}
    >
      <CardHeader className="flex flex-col gap-3 pb-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
              hasExceeded
                ? "bg-rose-100 text-rose-600"
                : "bg-amber-100 text-amber-600"
            )}
          >
            {hasExceeded ? (
              <Flame className="h-4.5 w-4.5" />
            ) : (
              <AlertTriangle className="h-4.5 w-4.5" />
            )}
          </span>
          <div>
            <CardTitle className="text-sm font-bold text-slate-900">
              {alerts.length} Category Budget{" "}
              {alerts.length === 1 ? "Alert" : "Alerts"}
            </CardTitle>
            <CardDescription className="text-xs text-slate-600">
              {hasExceeded
                ? `${exceededCount} ${exceededCount === 1 ? "category has" : "categories have"} reached or exceeded 100% of this month's limit.`
                : "Categories approaching your monthly threshold warning."}
            </CardDescription>
          </div>
        </div>

        {showManageLink ? (
          <Link
            href="/budgets"
            className={cn(
              buttonVariants({ size: "sm", variant: "outline" }),
              "shrink-0 bg-white"
            )}
          >
            Manage Budgets
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        ) : null}
      </CardHeader>

      <CardContent className="grid gap-2.5 sm:grid-cols-2">
        {alerts.map((alert) => {
          const isOver = alert.level === "exceeded";
          return (
            <div
              key={alert.budgetId}
              className={cn(
                "flex items-start gap-3 rounded-xl border bg-white p-3",
                isOver ? "border-rose-200" : "border-amber-200"
              )}
            >
              <CategoryIconBadge
                icon={alert.categoryIcon}
                color={alert.categoryColor}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="truncate text-xs font-semibold text-slate-900">
                    {alert.categoryName}
                  </span>
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-[10px] font-semibold",
                      isOver
                        ? "border-rose-200 bg-rose-50 text-rose-700"
                        : "border-amber-200 bg-amber-50 text-amber-700"
                    )}
                  >
                    {alert.utilizationPct}% used
                  </Badge>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {alert.message}
                </p>
              </div>
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}
