import type {
  BankAccount,
  Transaction,
  Wallet,
  WalletEntry,
} from "./types";

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

const MS_PER_DAY = 86_400_000;

function parseISODateUTC(iso: string): number {
  const [y, m, d] = iso.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

function formatISODateUTC(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDaysISO(iso: string, days: number): string {
  return formatISODateUTC(parseISODateUTC(iso) + days * MS_PER_DAY);
}

export function diffDaysISO(startISO: string, endISO: string): number {
  return Math.floor((parseISODateUTC(endISO) - parseISODateUTC(startISO)) / MS_PER_DAY);
}

export interface WalletCycleWindow {
  startDate: string;
  endDate: string;
  prevStartDate: string;
  prevEndDate: string;
  totalDays: number;
  elapsedDays: number;
  remainingDays: number;
}

export function getCurrentBudgetCycle(
  wallet: Pick<Wallet, "budget_period" | "period_days" | "period_start_date">,
  todayISO: string
): WalletCycleWindow {
  if (wallet.budget_period === "monthly") {
    const [year, month] = todayISO.split("-").map(Number);
    const startMs = Date.UTC(year, month - 1, 1);
    const endMs = Date.UTC(year, month, 0);
    const prevStartMs = Date.UTC(year, month - 2, 1);
    const prevEndMs = Date.UTC(year, month - 1, 0);

    const startDate = formatISODateUTC(startMs);
    const endDate = formatISODateUTC(endMs);
    const totalDays = Math.floor((endMs - startMs) / MS_PER_DAY) + 1;
    const rawElapsed = diffDaysISO(startDate, todayISO) + 1;
    const elapsedDays = Math.min(totalDays, Math.max(1, rawElapsed));

    return {
      startDate,
      endDate,
      prevStartDate: formatISODateUTC(prevStartMs),
      prevEndDate: formatISODateUTC(prevEndMs),
      totalDays,
      elapsedDays,
      remainingDays: Math.max(0, totalDays - elapsedDays),
    };
  }

  const cycleDays =
    wallet.budget_period === "weekly" ? 7 : Math.max(1, wallet.period_days ?? 7);
  const anchor = wallet.period_start_date;
  const diffFromAnchor = diffDaysISO(anchor, todayISO);
  const periodIndex = diffFromAnchor < 0 ? 0 : Math.floor(diffFromAnchor / cycleDays);

  const startDate = addDaysISO(anchor, periodIndex * cycleDays);
  const endDate = addDaysISO(startDate, cycleDays - 1);
  const prevStartDate = addDaysISO(startDate, -cycleDays);
  const prevEndDate = addDaysISO(startDate, -1);

  const rawElapsed = diffDaysISO(startDate, todayISO) + 1;
  const elapsedDays = Math.min(cycleDays, Math.max(1, rawElapsed));

  return {
    startDate,
    endDate,
    prevStartDate,
    prevEndDate,
    totalDays: cycleDays,
    elapsedDays,
    remainingDays: Math.max(0, cycleDays - elapsedDays),
  };
}

export interface WalletMetrics {
  wallet: Wallet;
  cycle: WalletCycleWindow;
  priorBalance: number;
  startingBalance: number;
  unrolledSurplus: number;
  periodAllocated: number;
  periodWithdrawn: number;
  periodAdjustments: number;
  periodGrossSpent: number;
  periodRefunds: number;
  periodIncome: number;
  periodNetSpent: number;
  prevPeriodNetSpent: number;
  periodAvailableBalance: number;
  totalLifetimeBalance: number;
  spendingLimit: number;
  remainingBudget: number;
  utilizationPct: number;
  avgDailySpend: number;
  projectedRemainingSpend: number;
  projectedTotalPeriodSpend: number;
  daysUntilDepleted: number | null;
  transactionCount: number;
  entryCount: number;
}

export function computeWalletMetrics(
  wallet: Wallet,
  entries: WalletEntry[],
  transactions: Transaction[],
  todayISO: string
): WalletMetrics {
  const cycle = getCurrentBudgetCycle(wallet, todayISO);
  const walletEntries = entries.filter((e) => e.wallet_id === wallet.id);
  const walletTxns = transactions.filter(
    (t) => t.spending_source === "wallet" && t.wallet_id === wallet.id
  );

  let priorEntriesNet = 0;
  let periodAllocated = 0;
  let periodWithdrawn = 0;
  let periodAdjustments = 0;

  for (const entry of walletEntries) {
    const signed =
      entry.entry_type === "allocation"
        ? entry.amount
        : entry.entry_type === "withdrawal"
          ? -entry.amount
          : entry.amount;

    if (entry.date < cycle.startDate) {
      priorEntriesNet += signed;
    } else if (entry.date <= cycle.endDate) {
      if (entry.entry_type === "allocation") periodAllocated += entry.amount;
      else if (entry.entry_type === "withdrawal") periodWithdrawn += entry.amount;
      else periodAdjustments += entry.amount;
    }
  }

  let priorTxnsNet = 0;
  let periodGrossSpent = 0;
  let periodRefunds = 0;
  let periodIncome = 0;
  let prevPeriodGrossSpent = 0;
  let prevPeriodRefunds = 0;

  for (const txn of walletTxns) {
    const signed = txn.type === "expense" ? -txn.amount : txn.amount;

    if (txn.date < cycle.startDate) {
      priorTxnsNet += signed;
      if (txn.date >= cycle.prevStartDate && txn.date <= cycle.prevEndDate) {
        if (txn.type === "expense") prevPeriodGrossSpent += txn.amount;
        else if (txn.type === "refund") prevPeriodRefunds += txn.amount;
      }
    } else if (txn.date <= cycle.endDate) {
      if (txn.type === "expense") periodGrossSpent += txn.amount;
      else if (txn.type === "refund") periodRefunds += txn.amount;
      else periodIncome += txn.amount;
    }
  }

  const priorBalance = round2(priorEntriesNet + priorTxnsNet);

  let startingBalance = priorBalance;
  let unrolledSurplus = 0;

  if (priorBalance > 0) {
    if (wallet.rollover_policy === "reset") {
      startingBalance = 0;
      unrolledSurplus = priorBalance;
    } else if (wallet.rollover_policy === "carry_partial") {
      const carried = round2(priorBalance * (wallet.rollover_percent / 100));
      startingBalance = carried;
      unrolledSurplus = round2(priorBalance - carried);
    }
  }

  const periodAllocatedR = round2(periodAllocated);
  const periodWithdrawnR = round2(periodWithdrawn);
  const periodAdjustmentsR = round2(periodAdjustments);
  const periodGrossSpentR = round2(periodGrossSpent);
  const periodRefundsR = round2(periodRefunds);
  const periodIncomeR = round2(periodIncome);

  const periodNetSpent = round2(periodGrossSpentR - periodRefundsR);
  const prevPeriodNetSpent = round2(prevPeriodGrossSpent - prevPeriodRefunds);

  const periodDelta = round2(
    periodAllocatedR -
      periodWithdrawnR +
      periodAdjustmentsR +
      periodIncomeR +
      periodRefundsR -
      periodGrossSpentR
  );

  const periodAvailableBalance = round2(startingBalance + periodDelta);
  const totalLifetimeBalance = round2(priorBalance + periodDelta);

  const spendingLimit = round2(wallet.spending_limit);
  const remainingBudget = round2(spendingLimit - periodNetSpent);
  const utilizationPct =
    spendingLimit > 0 ? round2((periodNetSpent / spendingLimit) * 100) : 0;

  const avgDailySpend = round2(
    Math.max(0, periodNetSpent) / cycle.elapsedDays
  );
  const projectedRemainingSpend = round2(avgDailySpend * cycle.remainingDays);
  const projectedTotalPeriodSpend = round2(
    Math.max(0, periodNetSpent) + projectedRemainingSpend
  );

  const daysUntilDepleted =
    avgDailySpend > 0 && periodAvailableBalance > 0
      ? Math.floor(periodAvailableBalance / avgDailySpend)
      : null;

  return {
    wallet,
    cycle,
    priorBalance,
    startingBalance,
    unrolledSurplus,
    periodAllocated: periodAllocatedR,
    periodWithdrawn: periodWithdrawnR,
    periodAdjustments: periodAdjustmentsR,
    periodGrossSpent: periodGrossSpentR,
    periodRefunds: periodRefundsR,
    periodIncome: periodIncomeR,
    periodNetSpent,
    prevPeriodNetSpent,
    periodAvailableBalance,
    totalLifetimeBalance,
    spendingLimit,
    remainingBudget,
    utilizationPct,
    avgDailySpend,
    projectedRemainingSpend,
    projectedTotalPeriodSpend,
    daysUntilDepleted,
    transactionCount: walletTxns.length,
    entryCount: walletEntries.length,
  };
}

export interface UpcomingRecurringPayment {
  transaction: Transaction;
  nextDueDate: string;
  monthlyEquivalent: number;
}

export interface ConsolidatedSummary {
  initialBankBalance: number;
  bankIncome: number;
  bankGrossExpenses: number;
  bankRefunds: number;
  bankNetExpenses: number;
  walletIncome: number;
  walletGrossExpenses: number;
  walletRefunds: number;
  walletNetExpenses: number;
  totalAllocatedToWallets: number;
  totalWithdrawnFromWallets: number;
  totalWalletAdjustments: number;
  netAllocatedToWallets: number;
  bankBalance: number;
  totalWalletBalance: number;
  totalActualFunds: number;
  consolidatedIncome: number;
  consolidatedNetExpenses: number;
  monthIncome: number;
  monthBankNetExpenses: number;
  monthWalletNetExpenses: number;
  monthConsolidatedExpenses: number;
  monthSavingsRate: number;
  upcomingRecurringBankPayments: UpcomingRecurringPayment[];
  monthlyRecurringBankTotal: number;
}

export function validateWalletAllocation(params: {
  amount: number;
  availableBankBalance: number;
  hasPrimaryBank: boolean;
}): { ok: true } | { ok: false; error: string } {
  const { amount, availableBankBalance, hasPrimaryBank } = params;
  if (!hasPrimaryBank) {
    return {
      ok: false,
      error: "Set up your Primary Bank account before creating or funding a wallet.",
    };
  }
  if (!Number.isFinite(amount) || amount < 0) {
    return { ok: false, error: "Enter a valid allocation amount." };
  }
  if (amount > round2(availableBankBalance)) {
    return {
      ok: false,
      error: `Allocation (₹${amount.toLocaleString("en-IN")}) exceeds your available Primary Bank balance (₹${round2(availableBankBalance).toLocaleString("en-IN")}).`,
    };
  }
  return { ok: true };
}

function getNextRecurringDueDate(lastDateISO: string, recurrence: "weekly" | "monthly", todayISO: string): string {
  let cursor = lastDateISO;
  let guard = 0;

  if (recurrence === "weekly") {
    while (cursor < todayISO && guard < 260) {
      cursor = addDaysISO(cursor, 7);
      guard += 1;
    }
    return cursor;
  }

  const parts = cursor.split("-").map(Number);
  let year = parts[0];
  let month = parts[1];
  const day = parts[2];
  while (cursor < todayISO && guard < 120) {
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
    const maxDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const clampedDay = Math.min(day, maxDay);
    cursor = `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
    guard += 1;
  }
  return cursor;
}

export function computeConsolidatedSummary(
  wallets: Wallet[],
  entries: WalletEntry[],
  transactions: Transaction[],
  todayISO: string,
  primaryBank?: Pick<BankAccount, "initial_balance"> | null
): ConsolidatedSummary {
  const monthPrefix = todayISO.slice(0, 7);

  let bankIncome = 0;
  let bankGrossExpenses = 0;
  let bankRefunds = 0;
  let walletIncome = 0;
  let walletGrossExpenses = 0;
  let walletRefunds = 0;

  let monthIncome = 0;
  let monthBankGross = 0;
  let monthBankRefunds = 0;
  let monthWalletGross = 0;
  let monthWalletRefunds = 0;

  const recurringBankExpenses: Transaction[] = [];

  for (const txn of transactions) {
    const inMonth = txn.date.startsWith(monthPrefix);

    if (txn.spending_source === "wallet") {
      if (txn.type === "income") {
        walletIncome += txn.amount;
        if (inMonth) monthIncome += txn.amount;
      } else if (txn.type === "refund") {
        walletRefunds += txn.amount;
        if (inMonth) monthWalletRefunds += txn.amount;
      } else {
        walletGrossExpenses += txn.amount;
        if (inMonth) monthWalletGross += txn.amount;
      }
    } else {
      if (txn.type === "income") {
        bankIncome += txn.amount;
        if (inMonth) monthIncome += txn.amount;
      } else if (txn.type === "refund") {
        bankRefunds += txn.amount;
        if (inMonth) monthBankRefunds += txn.amount;
      } else {
        bankGrossExpenses += txn.amount;
        if (inMonth) monthBankGross += txn.amount;
        if (txn.is_recurring) {
          recurringBankExpenses.push(txn);
        }
      }
    }
  }

  let totalAllocatedToWallets = 0;
  let totalWithdrawnFromWallets = 0;
  let totalWalletAdjustments = 0;

  for (const entry of entries) {
    if (entry.entry_type === "allocation") totalAllocatedToWallets += entry.amount;
    else if (entry.entry_type === "withdrawal")
      totalWithdrawnFromWallets += entry.amount;
    else totalWalletAdjustments += entry.amount;
  }

  const walletMetrics = wallets.map((w) =>
    computeWalletMetrics(w, entries, transactions, todayISO)
  );
  const totalWalletBalance = round2(
    walletMetrics.reduce((sum, m) => sum + m.totalLifetimeBalance, 0)
  );

  const initialBankBalance = round2(primaryBank?.initial_balance ?? 0);
  const bankIncomeR = round2(bankIncome);
  const bankGrossR = round2(bankGrossExpenses);
  const bankRefundsR = round2(bankRefunds);
  const bankNetExpenses = round2(bankGrossR - bankRefundsR);

  const walletIncomeR = round2(walletIncome);
  const walletGrossR = round2(walletGrossExpenses);
  const walletRefundsR = round2(walletRefunds);
  const walletNetExpenses = round2(walletGrossR - walletRefundsR);

  const totalAllocatedR = round2(totalAllocatedToWallets);
  const totalWithdrawnR = round2(totalWithdrawnFromWallets);
  const totalAdjustmentsR = round2(totalWalletAdjustments);
  const netAllocatedToWallets = round2(totalAllocatedR - totalWithdrawnR);

  const bankBalance = round2(
    initialBankBalance + bankIncomeR + bankRefundsR - bankGrossR - netAllocatedToWallets
  );
  const totalActualFunds = round2(bankBalance + totalWalletBalance);

  const consolidatedIncome = round2(bankIncomeR + walletIncomeR);
  const consolidatedNetExpenses = round2(bankNetExpenses + walletNetExpenses);

  const monthIncomeR = round2(monthIncome);
  const monthBankNetExpenses = round2(monthBankGross - monthBankRefunds);
  const monthWalletNetExpenses = round2(monthWalletGross - monthWalletRefunds);
  const monthConsolidatedExpenses = round2(
    monthBankNetExpenses + monthWalletNetExpenses
  );
  const monthSavingsRate =
    monthIncomeR > 0
      ? round2(((monthIncomeR - monthConsolidatedExpenses) / monthIncomeR) * 100)
      : 0;

  const upcomingRecurringBankPayments = recurringBankExpenses
    .map((txn) => {
      const rec = txn.recurrence ?? "monthly";
      const nextDueDate = getNextRecurringDueDate(txn.date, rec, todayISO);
      const monthlyEquivalent =
        rec === "weekly" ? round2((txn.amount * 52) / 12) : round2(txn.amount);
      return {
        transaction: txn,
        nextDueDate,
        monthlyEquivalent,
      };
    })
    .sort((a, b) => a.nextDueDate.localeCompare(b.nextDueDate));

  const monthlyRecurringBankTotal = round2(
    upcomingRecurringBankPayments.reduce(
      (sum, item) => sum + item.monthlyEquivalent,
      0
    )
  );

  return {
    initialBankBalance,
    bankIncome: bankIncomeR,
    bankGrossExpenses,
    bankRefunds: bankRefundsR,
    bankNetExpenses,
    walletIncome: walletIncomeR,
    walletGrossExpenses: walletGrossR,
    walletRefunds: walletRefundsR,
    walletNetExpenses,
    totalAllocatedToWallets: totalAllocatedR,
    totalWithdrawnFromWallets: totalWithdrawnR,
    totalWalletAdjustments: totalAdjustmentsR,
    netAllocatedToWallets,
    bankBalance,
    totalWalletBalance,
    totalActualFunds,
    consolidatedIncome,
    consolidatedNetExpenses,
    monthIncome: monthIncomeR,
    monthBankNetExpenses,
    monthWalletNetExpenses,
    monthConsolidatedExpenses,
    monthSavingsRate,
    upcomingRecurringBankPayments,
    monthlyRecurringBankTotal,
  };
}
