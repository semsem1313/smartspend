import { formatINR } from "../format.ts";
import type { BankAccount, Category, Transaction } from "./types.ts";
import {
  round2,
  type ConsolidatedSummary,
  type WalletMetrics,
} from "./wallet-engine.ts";

export type InsightScope = "wallet" | "bank" | "consolidated";

export interface InsightItem {
  id: string;
  scope: InsightScope;
  severity: "info" | "warning" | "positive";
  title: string;
  message: string;
  metric?: string;
  walletId?: string;
}

export function generateWalletInsights(
  walletMetricsList: WalletMetrics[],
  transactions: Transaction[],
  categories: Category[],
  todayISO: string
): InsightItem[] {
  const insights: InsightItem[] = [];
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const activeMetrics = walletMetricsList.filter((m) => !m.wallet.archived_at);

  if (activeMetrics.length === 0) {
    return [
      {
        id: "wallet-empty",
        scope: "wallet",
        severity: "info",
        title: "Create your first spending wallet",
        message:
          'Separate everyday spends like chai, mess, and Amazon orders by creating a weekly "Daily Spending" wallet.',
      },
    ];
  }

  const walletTransactionsOnly = transactions.filter(
    (t) => t.spending_source === "wallet"
  );

  for (const metrics of activeMetrics) {
    const { wallet, cycle } = metrics;
    const periodLabel =
      wallet.budget_period === "weekly"
        ? "weekly"
        : wallet.budget_period === "monthly"
          ? "monthly"
          : `${cycle.totalDays}-day`;

    if (metrics.utilizationPct >= 100) {
      insights.push({
        id: `wallet-util-over-${wallet.id}`,
        scope: "wallet",
        severity: "warning",
        walletId: wallet.id,
        title: `${wallet.name}: Budget limit exceeded`,
        message: `You have spent ${metrics.utilizationPct}% (${formatINR(metrics.periodNetSpent)}) of your ${formatINR(metrics.spendingLimit)} ${periodLabel} wallet budget.`,
        metric: `${metrics.utilizationPct}% used`,
      });
    } else if (metrics.utilizationPct >= 70) {
      insights.push({
        id: `wallet-util-high-${wallet.id}`,
        scope: "wallet",
        severity: "warning",
        walletId: wallet.id,
        title: `${wallet.name}: ${Math.round(metrics.utilizationPct)}% of budget used`,
        message: `You have spent ${Math.round(metrics.utilizationPct)}% of your ${periodLabel} wallet budget (${formatINR(metrics.periodNetSpent)} of ${formatINR(metrics.spendingLimit)}).`,
        metric: `${formatINR(Math.max(0, metrics.remainingBudget))} left`,
      });
    } else if (metrics.periodNetSpent > 0) {
      insights.push({
        id: `wallet-util-ok-${wallet.id}`,
        scope: "wallet",
        severity: "positive",
        walletId: wallet.id,
        title: `${wallet.name}: On track`,
        message: `You have used ${Math.round(metrics.utilizationPct)}% of your ${periodLabel} wallet budget, with ${formatINR(metrics.periodAvailableBalance)} available.`,
        metric: `${formatINR(metrics.periodAvailableBalance)} available`,
      });
    }

    if (
      metrics.daysUntilDepleted !== null &&
      cycle.remainingDays > 0 &&
      metrics.daysUntilDepleted < cycle.remainingDays &&
      metrics.periodNetSpent > 0
    ) {
      const daysShort = cycle.remainingDays - metrics.daysUntilDepleted;
      insights.push({
        id: `wallet-runout-${wallet.id}`,
        scope: "wallet",
        severity: "warning",
        walletId: wallet.id,
        title: `${wallet.name}: Early depletion risk`,
        message: `At your current spending rate (${formatINR(metrics.avgDailySpend)}/day), your wallet may run out ${daysShort} ${daysShort === 1 ? "day" : "days"} before the period ends.`,
        metric: `~${metrics.daysUntilDepleted}d runway`,
      });
    }

    if (metrics.avgDailySpend > 0) {
      insights.push({
        id: `wallet-daily-${wallet.id}`,
        scope: "wallet",
        severity: "info",
        walletId: wallet.id,
        title: `${wallet.name}: Daily pace`,
        message: `Your average daily wallet spending is ${formatINR(metrics.avgDailySpend)} across ${cycle.elapsedDays} ${cycle.elapsedDays === 1 ? "day" : "days"} this period.`,
        metric: `${formatINR(metrics.avgDailySpend)}/day`,
      });
    }

    if (metrics.unrolledSurplus > 0) {
      insights.push({
        id: `wallet-surplus-${wallet.id}`,
        scope: "wallet",
        severity: "info",
        walletId: wallet.id,
        title: `${wallet.name}: Unused prior funds preserved`,
        message: `${formatINR(metrics.unrolledSurplus)} from earlier periods is held aside by your rollover policy rather than discarded. You can return it to your bank anytime.`,
        metric: `${formatINR(metrics.unrolledSurplus)} surplus`,
      });
    }

    const thisWalletTxns = walletTransactionsOnly.filter(
      (t) => t.wallet_id === wallet.id
    );

    // Category-level period-over-period comparison (e.g., snacks higher than last week)
    const currentByCat = new Map<string, number>();
    const prevByCat = new Map<string, number>();
    let microCount = 0;
    let microTotal = 0;

    for (const txn of thisWalletTxns) {
      const catName = txn.category_id
        ? (categoryById.get(txn.category_id)?.name ?? "Uncategorised")
        : "Uncategorised";
      const delta =
        txn.type === "expense"
          ? txn.amount
          : txn.type === "refund"
            ? -txn.amount
            : 0;
      if (delta === 0) continue;

      if (txn.date >= cycle.startDate && txn.date <= cycle.endDate) {
        currentByCat.set(catName, round2((currentByCat.get(catName) ?? 0) + delta));
        if (txn.type === "expense" && txn.amount <= 150) {
          microCount += 1;
          microTotal += txn.amount;
        }
      } else if (txn.date >= cycle.prevStartDate && txn.date <= cycle.prevEndDate) {
        prevByCat.set(catName, round2((prevByCat.get(catName) ?? 0) + delta));
      }
    }

    for (const [catName, currAmt] of currentByCat.entries()) {
      const prevAmt = prevByCat.get(catName) ?? 0;
      if (currAmt > 0 && prevAmt > 0 && currAmt > prevAmt * 1.15) {
        const diff = round2(currAmt - prevAmt);
        insights.push({
          id: `wallet-cat-spike-${wallet.id}-${catName}`,
          scope: "wallet",
          severity: "warning",
          walletId: wallet.id,
          title: `${catName} spending is up`,
          message: `Your ${catName.toLowerCase()} expenses (${formatINR(currAmt)}) in ${wallet.name} are ${formatINR(diff)} higher than the previous ${periodLabel} period (${formatINR(prevAmt)}).`,
          metric: `+${formatINR(diff)}`,
        });
        break;
      }
    }

    if (microCount >= 3 && microTotal >= 100) {
      const saveTarget = Math.round((microTotal * 0.3) / 10) * 10 || Math.round(microTotal * 0.25);
      if (saveTarget > 0) {
        insights.push({
          id: `wallet-micro-save-${wallet.id}`,
          scope: "wallet",
          severity: "info",
          walletId: wallet.id,
          title: `Micro-spend savings opportunity`,
          message: `You logged ${microCount} small purchases (≤ ₹150) totalling ${formatINR(round2(microTotal))} in ${wallet.name}. You can save ~${formatINR(saveTarget)} this period by trimming unnecessary small purchases.`,
          metric: `Save ~${formatINR(saveTarget)}`,
        });
      }
    }
  }

  // Fallback if active wallets exist but no transactions yet in current window
  if (
    insights.length === 0 &&
    walletTransactionsOnly.filter((t) => t.date <= todayISO).length === 0
  ) {
    insights.push({
      id: "wallet-ready-to-log",
      scope: "wallet",
      severity: "info",
      title: "Wallets are funded and ready",
      message:
        "Assign everyday purchases like mess bills, snacks, and local transport to a wallet to see daily pace and depletion forecasts.",
    });
  }

  return insights;
}

export function generateBankInsights(
  transactions: Transaction[],
  categories: Category[],
  summary: ConsolidatedSummary,
  primaryBank?: Pick<BankAccount, "name" | "initial_balance"> | null
): InsightItem[] {
  const insights: InsightItem[] = [];
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const bankLabel = primaryBank?.name ?? "Primary Bank";

  // Strictly only bank-sourced expenses
  const bankExpenses = transactions.filter(
    (t) => t.spending_source === "bank" && t.type === "expense"
  );

  const recurring = summary.upcomingRecurringBankPayments;
  const monthlyRecurringTotal = summary.monthlyRecurringBankTotal;

  if (
    !primaryBank &&
    recurring.length === 0 &&
    bankExpenses.length === 0 &&
    summary.bankIncome === 0
  ) {
    return [
      {
        id: "bank-empty",
        scope: "bank",
        severity: "info",
        title: "Set up your Primary Bank account",
        message:
          "Configure your primary bank account under Bank & Wallet, then add income and recurring bills (Spotify, Netflix, rent) to monitor fixed commitments.",
      },
    ];
  }

  if (summary.bankIncome > 0 || summary.initialBankBalance > 0) {
    insights.push({
      id: "bank-cashflow-overview",
      scope: "bank",
      severity: "info",
      title: `${bankLabel}: Cashflow summary`,
      message: `${bankLabel} holds ${formatINR(summary.bankBalance)} available after ${formatINR(summary.bankIncome)} in recorded income, ${formatINR(summary.bankNetExpenses)} in direct bank expenses, and ${formatINR(summary.netAllocatedToWallets)} transferred to wallets.`,
      metric: `${formatINR(summary.bankBalance)} avail.`,
    });
  }

  if (recurring.length > 0) {
    insights.push({
      id: "bank-recurring-total",
      scope: "bank",
      severity: "info",
      title: "Monthly recurring bank commitments",
      message: `Your monthly recurring bank payments and subscriptions total ${formatINR(monthlyRecurringTotal)} across ${recurring.length} active ${recurring.length === 1 ? "item" : "items"}.`,
      metric: `${formatINR(monthlyRecurringTotal)}/mo`,
    });

    const topRecurring = [...recurring]
      .sort((a, b) => b.monthlyEquivalent - a.monthlyEquivalent)
      .slice(0, 2);

    const topNames = topRecurring.map(
      (item) =>
        item.transaction.note ||
        (item.transaction.category_id
          ? categoryById.get(item.transaction.category_id)?.name
          : null) ||
        "Recurring payment"
    );
    const topSum = round2(
      topRecurring.reduce((s, item) => s + item.monthlyEquivalent, 0)
    );
    const topShare =
      monthlyRecurringTotal > 0
        ? Math.round((topSum / monthlyRecurringTotal) * 100)
        : 0;

    insights.push({
      id: "bank-top-recurring",
      scope: "bank",
      severity: "info",
      title: "Largest recurring charges",
      message: `${topNames.join(" and ")} account for ${formatINR(topSum)} (${topShare}%) of your monthly recurring bank expenses.`,
      metric: `${topShare}% share`,
    });

    if (summary.bankBalance < monthlyRecurringTotal) {
      insights.push({
        id: "bank-recurring-risk",
        scope: "bank",
        severity: "warning",
        title: "Upcoming recurring payments exceed bank balance",
        message: `Your upcoming recurring payments (${formatINR(monthlyRecurringTotal)}/mo) exceed your current bank balance (${formatINR(summary.bankBalance)}). Avoid transferring more funds to wallets until bills clear.`,
        metric: `Short by ${formatINR(round2(monthlyRecurringTotal - summary.bankBalance))}`,
      });
    } else {
      const buffer = round2(summary.bankBalance - monthlyRecurringTotal);
      insights.push({
        id: "bank-recurring-buffer",
        scope: "bank",
        severity: "positive",
        title: "Bank balance covers upcoming bills",
        message: `Upcoming recurring payments (${formatINR(monthlyRecurringTotal)}) will leave ${formatINR(buffer)} available in your primary bank account.`,
        metric: `${formatINR(buffer)} buffer`,
      });
    }

    const subscriptionItems = recurring.filter((item) => {
      const catName = item.transaction.category_id
        ? (categoryById.get(item.transaction.category_id)?.name ?? "")
        : "";
      const text = `${item.transaction.note ?? ""} ${catName}`.toLowerCase();
      return /subscription|spotify|netflix|prime|youtube|hotstar|icloud|apple/.test(
        text
      );
    });

    if (subscriptionItems.length >= 2) {
      const subTotal = round2(
        subscriptionItems.reduce((s, i) => s + i.monthlyEquivalent, 0)
      );
      insights.push({
        id: "bank-subscription-audit",
        scope: "bank",
        severity: "info",
        title: "Review recurring subscriptions",
        message: `You have ${subscriptionItems.length} active subscriptions totalling ${formatINR(subTotal)}/month. Consider pausing any you rarely use during exam or break months.`,
        metric: `${subscriptionItems.length} active`,
      });
    }
  } else {
    insights.push({
      id: "bank-no-recurring",
      scope: "bank",
      severity: "info",
      title: "No recurring bank bills marked yet",
      message:
        'Mark subscriptions (Spotify, Netflix) or rent as "Recurring" under Primary Bank so SmartSpend can project upcoming bank deductions separately from wallets.',
    });
  }

  return insights;
}

export function generateConsolidatedInsights(
  summary: ConsolidatedSummary,
  walletMetricsList: WalletMetrics[],
  primaryBank?: Pick<BankAccount, "name" | "initial_balance"> | null
): InsightItem[] {
  const insights: InsightItem[] = [];
  const totalNet = summary.consolidatedNetExpenses;
  const activeCount = walletMetricsList.filter((m) => !m.wallet.archived_at).length;
  const bankLabel = primaryBank?.name ?? "Primary Bank";

  if (primaryBank || summary.totalActualFunds > 0) {
    insights.push({
      id: "consolidated-actual-funds",
      scope: "consolidated",
      severity: "info",
      title: "Total actual funds across Bank & Wallets",
      message: `You currently hold ${formatINR(summary.totalActualFunds)} overall: ${formatINR(summary.bankBalance)} in ${bankLabel} and ${formatINR(summary.totalWalletBalance)} across ${activeCount} active ${activeCount === 1 ? "wallet" : "wallets"}.`,
      metric: formatINR(summary.totalActualFunds),
    });
  }

  if (totalNet > 0) {
    const walletShare = Math.round((summary.walletNetExpenses / totalNet) * 100);
    const bankShare = 100 - walletShare;
    insights.push({
      id: "consolidated-split",
      scope: "consolidated",
      severity: "info",
      title: "Wallet vs. Bank spending split",
      message: `Of ${formatINR(totalNet)} in true expenses (transfers excluded), ${formatINR(summary.walletNetExpenses)} (${walletShare}%) came from spending wallets and ${formatINR(summary.bankNetExpenses)} (${bankShare}%) directly from Primary Bank.`,
      metric: `${walletShare}% / ${bankShare}%`,
    });
  }

  if (summary.totalAllocatedToWallets > 0) {
    insights.push({
      id: "consolidated-transfers",
      scope: "consolidated",
      severity: "positive",
      title: "Wallet allocations kept separate from expenses",
      message: `You allocated ${formatINR(summary.totalAllocatedToWallets)} across ${activeCount} active ${activeCount === 1 ? "wallet" : "wallets"} (${formatINR(summary.totalWalletBalance)} currently held in wallets). Transfers do not inflate your total expenses.`,
      metric: `${formatINR(summary.totalWalletBalance)} in wallets`,
    });
  }

  if (summary.monthIncome > 0) {
    insights.push({
      id: "consolidated-savings-rate",
      scope: "consolidated",
      severity: summary.monthSavingsRate >= 20 ? "positive" : "warning",
      title: "This month's consolidated savings rate",
      message: `Across both bank and wallets this month, you earned ${formatINR(summary.monthIncome)} and spent ${formatINR(summary.monthConsolidatedExpenses)} (${summary.monthSavingsRate}% savings rate).`,
      metric: `${summary.monthSavingsRate}% saved`,
    });
  }

  if (insights.length === 0) {
    insights.push({
      id: "consolidated-empty",
      scope: "consolidated",
      severity: "info",
      title: "Consolidated overview builds automatically",
      message:
        "Add bank income, allocate part of it to a wallet, and log expenses to see true spending without double counting.",
    });
  }

  return insights;
}
