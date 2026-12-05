import {
  PAYMENT_METHODS,
  type BankAccount,
  type Category,
  type PaymentMethod,
  type SpendingSource,
  type Transaction,
  type Wallet,
  type WalletEntry,
} from "./types.ts";
import { addDaysISO, diffDaysISO, round2 } from "./wallet-engine.ts";

export const DATE_RANGE_PRESETS = [
  "this_month",
  "last_30d",
  "last_3m",
  "last_6m",
  "this_year",
  "all_time",
  "custom",
] as const;

export type DateRangePreset = (typeof DATE_RANGE_PRESETS)[number];

export type ReportSourceFilter = "all" | "bank" | "wallet" | `wallet:${string}`;

export interface ResolvedDateRange {
  preset: DateRangePreset;
  startDate: string;
  endDate: string;
  label: string;
  dayCount: number;
}

export interface PeriodCashflowPoint {
  key: string;
  label: string;
  income: number;
  expenses: number;
  savings: number;
}

export interface SpendTrendPoint {
  key: string;
  label: string;
  bankSpend: number;
  walletSpend: number;
  totalSpend: number;
  cumulativeSpend: number;
}

export interface CategorySlice {
  categoryId: string;
  name: string;
  color: string;
  icon: string;
  amount: number;
  percentage: number;
  count: number;
  bankAmount: number;
  walletAmount: number;
}

export interface PaymentMethodSlice {
  method: PaymentMethod;
  amount: number;
  percentage: number;
  count: number;
}

export interface TopExpenseItem {
  id: string;
  date: string;
  amount: number;
  note: string | null;
  categoryName: string;
  categoryColor: string;
  categoryIcon: string;
  paymentMethod: PaymentMethod;
  sourceLabel: string;
  spendingSource: SpendingSource;
  isRecurring: boolean;
}

export interface ReportKPIs {
  totalIncome: number;
  walletAllocatedIn: number;
  grossExpenses: number;
  totalRefunds: number;
  netExpenses: number;
  netSavings: number;
  savingsRatePct: number | null;
  dailyAvgSpend: number;
  transactionCount: number;
  previousPeriodNetExpenses: number;
  spendDeltaPct: number | null;
  bankNetExpenses: number;
  walletNetExpenses: number;
  recurringBankExpenses: number;
  discretionaryExpenses: number;
}

export interface FinancialReport {
  range: ResolvedDateRange;
  bucketGranularity: "week" | "month";
  kpis: ReportKPIs;
  cashflowSeries: PeriodCashflowPoint[];
  spendTrend: SpendTrendPoint[];
  categoryBreakdown: CategorySlice[];
  paymentMethodBreakdown: PaymentMethodSlice[];
  topExpenses: TopExpenseItem[];
}

export interface ComputeFinancialReportInput {
  transactions: Transaction[];
  categories: Category[];
  wallets: Wallet[];
  walletEntries: WalletEntry[];
  primaryBank: BankAccount | null;
  today: string;
  preset: DateRangePreset;
  sourceFilter: ReportSourceFilter;
  customStart?: string;
  customEnd?: string;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const SHORT_DAY_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

const SHORT_DAY_YEAR_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const MONTH_LABEL_FORMATTER = new Intl.DateTimeFormat("en-IN", {
  month: "short",
  year: "2-digit",
  timeZone: "UTC",
});

function formatShortDay(iso: string): string {
  return SHORT_DAY_FORMATTER.format(new Date(`${iso}T00:00:00Z`));
}

function formatRangeLabel(startDate: string, endDate: string): string {
  if (startDate === endDate) {
    return SHORT_DAY_YEAR_FORMATTER.format(new Date(`${startDate}T00:00:00Z`));
  }
  const sameYear = startDate.slice(0, 4) === endDate.slice(0, 4);
  const startText = sameYear
    ? formatShortDay(startDate)
    : SHORT_DAY_YEAR_FORMATTER.format(new Date(`${startDate}T00:00:00Z`));
  const endText = SHORT_DAY_YEAR_FORMATTER.format(
    new Date(`${endDate}T00:00:00Z`)
  );
  return `${startText} – ${endText}`;
}

function formatMonthBucketLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split("-").map(Number);
  return MONTH_LABEL_FORMATTER.format(new Date(Date.UTC(y, m - 1, 1)));
}

function firstDayOfMonthOffset(todayISO: string, monthsBack: number): string {
  const [year, month] = todayISO.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1 - monthsBack, 1))
    .toISOString()
    .slice(0, 10);
}

function listMonthKeys(startDate: string, endDate: string): string[] {
  const [startY, startM] = startDate.slice(0, 7).split("-").map(Number);
  const [endY, endM] = endDate.slice(0, 7).split("-").map(Number);
  const keys: string[] = [];
  let y = startY;
  let m = startM;
  while (y < endY || (y === endY && m <= endM)) {
    keys.push(`${y}-${String(m).padStart(2, "0")}`);
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return keys;
}

export function resolveDateRange(
  preset: DateRangePreset,
  today: string,
  transactions: Pick<Transaction, "date">[],
  customStart?: string,
  customEnd?: string
): ResolvedDateRange {
  const defaultMonthStart = `${today.slice(0, 7)}-01`;
  let startDate = defaultMonthStart;
  let endDate = today;

  switch (preset) {
    case "this_month":
      startDate = defaultMonthStart;
      endDate = today;
      break;
    case "last_30d":
      startDate = addDaysISO(today, -29);
      endDate = today;
      break;
    case "last_3m":
      startDate = firstDayOfMonthOffset(today, 2);
      endDate = today;
      break;
    case "last_6m":
      startDate = firstDayOfMonthOffset(today, 5);
      endDate = today;
      break;
    case "this_year":
      startDate = `${today.slice(0, 4)}-01-01`;
      endDate = today;
      break;
    case "all_time": {
      if (transactions.length === 0) {
        startDate = defaultMonthStart;
        endDate = today;
      } else {
        let earliest = transactions[0].date;
        let latest = transactions[0].date;
        for (const tx of transactions) {
          if (tx.date < earliest) earliest = tx.date;
          if (tx.date > latest) latest = tx.date;
        }
        startDate = earliest <= today ? earliest : today;
        endDate = latest > today ? latest : today;
      }
      break;
    }
    case "custom": {
      const validStart =
        customStart && ISO_DATE_RE.test(customStart)
          ? customStart
          : defaultMonthStart;
      const validEnd =
        customEnd && ISO_DATE_RE.test(customEnd) ? customEnd : today;
      if (validStart <= validEnd) {
        startDate = validStart;
        endDate = validEnd;
      } else {
        startDate = validEnd;
        endDate = validStart;
      }
      break;
    }
  }

  const dayCount = Math.max(1, diffDaysISO(startDate, endDate) + 1);

  return {
    preset,
    startDate,
    endDate,
    label: formatRangeLabel(startDate, endDate),
    dayCount,
  };
}

function matchesSourceFilter(
  tx: Transaction,
  sourceFilter: ReportSourceFilter
): boolean {
  if (sourceFilter === "all") return true;
  if (sourceFilter === "bank") return tx.spending_source === "bank";
  if (sourceFilter === "wallet") return tx.spending_source === "wallet";
  const walletId = sourceFilter.slice("wallet:".length);
  return tx.spending_source === "wallet" && tx.wallet_id === walletId;
}

function matchesWalletEntryFilter(
  entry: WalletEntry,
  sourceFilter: ReportSourceFilter
): boolean {
  if (sourceFilter === "wallet") return true;
  if (sourceFilter.startsWith("wallet:")) {
    return entry.wallet_id === sourceFilter.slice("wallet:".length);
  }
  return false;
}

function signedWalletAllocation(entry: WalletEntry): number {
  if (entry.entry_type === "allocation") return entry.amount;
  if (entry.entry_type === "withdrawal") return -entry.amount;
  return Math.max(0, entry.amount);
}

interface SpendAccumulator {
  bankGross: number;
  bankRefund: number;
  walletGross: number;
  walletRefund: number;
}

function emptySpendAccumulator(): SpendAccumulator {
  return { bankGross: 0, bankRefund: 0, walletGross: 0, walletRefund: 0 };
}

function addSpendTxn(acc: SpendAccumulator, tx: Transaction): void {
  if (tx.type === "expense") {
    if (tx.spending_source === "wallet") acc.walletGross += tx.amount;
    else acc.bankGross += tx.amount;
  } else if (tx.type === "refund") {
    if (tx.spending_source === "wallet") acc.walletRefund += tx.amount;
    else acc.bankRefund += tx.amount;
  }
}

export function computeFinancialReport(
  input: ComputeFinancialReportInput
): FinancialReport {
  const {
    transactions,
    categories,
    wallets,
    walletEntries,
    primaryBank,
    today,
    preset,
    sourceFilter,
    customStart,
    customEnd,
  } = input;

  const range = resolveDateRange(
    preset,
    today,
    transactions,
    customStart,
    customEnd
  );

  const isWalletScoped =
    sourceFilter === "wallet" || sourceFilter.startsWith("wallet:");

  const prevEndDate = addDaysISO(range.startDate, -1);
  const prevStartDate = addDaysISO(prevEndDate, -(range.dayCount - 1));

  const categoryMap = new Map<string, Category>();
  for (const cat of categories) {
    categoryMap.set(cat.id, cat);
  }

  const walletMap = new Map<string, Wallet>();
  for (const w of wallets) {
    walletMap.set(w.id, w);
  }

  const filteredTxns: Transaction[] = [];
  let prevGross = 0;
  let prevRefunds = 0;

  for (const tx of transactions) {
    if (!matchesSourceFilter(tx, sourceFilter)) continue;

    if (tx.date >= range.startDate && tx.date <= range.endDate) {
      filteredTxns.push(tx);
    } else if (tx.date >= prevStartDate && tx.date <= prevEndDate) {
      if (tx.type === "expense") prevGross += tx.amount;
      else if (tx.type === "refund") prevRefunds += tx.amount;
    }
  }

  const filteredWalletEntries = isWalletScoped
    ? walletEntries.filter(
        (entry) =>
          entry.date >= range.startDate &&
          entry.date <= range.endDate &&
          matchesWalletEntryFilter(entry, sourceFilter)
      )
    : [];

  let totalIncome = 0;
  let grossExpenses = 0;
  let totalRefunds = 0;
  let bankGross = 0;
  let bankRefunds = 0;
  let walletGross = 0;
  let walletRefunds = 0;
  let recurringBankGross = 0;
  let recurringBankRefunds = 0;

  for (const tx of filteredTxns) {
    if (tx.type === "income") {
      totalIncome += tx.amount;
    } else if (tx.type === "expense") {
      grossExpenses += tx.amount;
      if (tx.spending_source === "wallet") {
        walletGross += tx.amount;
      } else {
        bankGross += tx.amount;
        if (tx.is_recurring) recurringBankGross += tx.amount;
      }
    } else if (tx.type === "refund") {
      totalRefunds += tx.amount;
      if (tx.spending_source === "wallet") {
        walletRefunds += tx.amount;
      } else {
        bankRefunds += tx.amount;
        if (tx.is_recurring) recurringBankRefunds += tx.amount;
      }
    }
  }

  let walletAllocatedIn = 0;
  for (const entry of filteredWalletEntries) {
    walletAllocatedIn += signedWalletAllocation(entry);
  }
  walletAllocatedIn = round2(walletAllocatedIn);

  totalIncome = round2(totalIncome);
  grossExpenses = round2(grossExpenses);
  totalRefunds = round2(totalRefunds);

  const netExpenses = round2(Math.max(0, grossExpenses - totalRefunds));
  const bankNetExpenses = round2(Math.max(0, bankGross - bankRefunds));
  const walletNetExpenses = round2(Math.max(0, walletGross - walletRefunds));
  const recurringBankExpenses = round2(
    Math.max(0, recurringBankGross - recurringBankRefunds)
  );
  const discretionaryExpenses = round2(
    Math.max(0, netExpenses - recurringBankExpenses)
  );

  const effectiveInflow = isWalletScoped ? walletAllocatedIn : totalIncome;
  const netSavings = round2(effectiveInflow - netExpenses);
  const savingsRatePct =
    effectiveInflow > 0
      ? round2((netSavings / effectiveInflow) * 100)
      : null;

  const dailyAvgSpend = round2(netExpenses / range.dayCount);
  const previousPeriodNetExpenses = round2(
    Math.max(0, prevGross - prevRefunds)
  );
  const spendDeltaPct =
    previousPeriodNetExpenses > 0
      ? round2(
          ((netExpenses - previousPeriodNetExpenses) /
            previousPeriodNetExpenses) *
            100
        )
      : null;

  // 1. Cashflow series (weekly <= 45d, monthly > 45d)
  const bucketGranularity: "week" | "month" =
    range.dayCount <= 45 ? "week" : "month";
  const cashflowSeries: PeriodCashflowPoint[] = [];

  if (bucketGranularity === "week") {
    let cursor = range.startDate;
    while (cursor <= range.endDate) {
      const candidateEnd = addDaysISO(cursor, 6);
      const chunkEnd =
        candidateEnd <= range.endDate ? candidateEnd : range.endDate;
      let bucketInflow = 0;
      let bucketGross = 0;
      let bucketRefund = 0;

      for (const tx of filteredTxns) {
        if (tx.date < cursor || tx.date > chunkEnd) continue;
        if (tx.type === "income" && !isWalletScoped) bucketInflow += tx.amount;
        else if (tx.type === "expense") bucketGross += tx.amount;
        else if (tx.type === "refund") bucketRefund += tx.amount;
      }

      if (isWalletScoped) {
        for (const entry of filteredWalletEntries) {
          if (entry.date < cursor || entry.date > chunkEnd) continue;
          bucketInflow += signedWalletAllocation(entry);
        }
      }

      const income = round2(bucketInflow);
      const expenses = Math.max(0, round2(bucketGross - bucketRefund));
      cashflowSeries.push({
        key: cursor,
        label:
          cursor === chunkEnd
            ? formatShortDay(cursor)
            : `${formatShortDay(cursor)} – ${formatShortDay(chunkEnd)}`,
        income,
        expenses,
        savings: round2(income - expenses),
      });

      cursor = addDaysISO(chunkEnd, 1);
    }
  } else {
    const monthKeys = listMonthKeys(range.startDate, range.endDate);
    const monthMap = new Map<
      string,
      { inflow: number; gross: number; refund: number }
    >();
    for (const key of monthKeys) {
      monthMap.set(key, { inflow: 0, gross: 0, refund: 0 });
    }

    for (const tx of filteredTxns) {
      const bucket = monthMap.get(tx.date.slice(0, 7));
      if (!bucket) continue;
      if (tx.type === "income" && !isWalletScoped) bucket.inflow += tx.amount;
      else if (tx.type === "expense") bucket.gross += tx.amount;
      else if (tx.type === "refund") bucket.refund += tx.amount;
    }

    if (isWalletScoped) {
      for (const entry of filteredWalletEntries) {
        const bucket = monthMap.get(entry.date.slice(0, 7));
        if (!bucket) continue;
        bucket.inflow += signedWalletAllocation(entry);
      }
    }

    for (const key of monthKeys) {
      const bucket = monthMap.get(key)!;
      const income = round2(bucket.inflow);
      const expenses = Math.max(0, round2(bucket.gross - bucket.refund));
      cashflowSeries.push({
        key,
        label: formatMonthBucketLabel(key),
        income,
        expenses,
        savings: round2(income - expenses),
      });
    }
  }

  // 2. Spend trend (daily <= 90d, weekly > 90d)
  const spendTrend: SpendTrendPoint[] = [];
  let runningCumulative = 0;

  if (range.dayCount <= 90) {
    const dayMap = new Map<string, SpendAccumulator>();
    for (const tx of filteredTxns) {
      if (tx.type !== "expense" && tx.type !== "refund") continue;
      let acc = dayMap.get(tx.date);
      if (!acc) {
        acc = emptySpendAccumulator();
        dayMap.set(tx.date, acc);
      }
      addSpendTxn(acc, tx);
    }

    let cursor = range.startDate;
    while (cursor <= range.endDate) {
      const acc = dayMap.get(cursor);
      const bankSpend = acc
        ? Math.max(0, round2(acc.bankGross - acc.bankRefund))
        : 0;
      const walletSpend = acc
        ? Math.max(0, round2(acc.walletGross - acc.walletRefund))
        : 0;
      const totalSpend = acc
        ? Math.max(
            0,
            round2(
              acc.bankGross + acc.walletGross - (acc.bankRefund + acc.walletRefund)
            )
          )
        : 0;
      runningCumulative = round2(runningCumulative + totalSpend);

      spendTrend.push({
        key: cursor,
        label: formatShortDay(cursor),
        bankSpend,
        walletSpend,
        totalSpend,
        cumulativeSpend: runningCumulative,
      });
      cursor = addDaysISO(cursor, 1);
    }
  } else {
    let cursor = range.startDate;
    while (cursor <= range.endDate) {
      const candidateEnd = addDaysISO(cursor, 6);
      const chunkEnd =
        candidateEnd <= range.endDate ? candidateEnd : range.endDate;
      const acc = emptySpendAccumulator();

      for (const tx of filteredTxns) {
        if (tx.date < cursor || tx.date > chunkEnd) continue;
        addSpendTxn(acc, tx);
      }

      const bankSpend = Math.max(0, round2(acc.bankGross - acc.bankRefund));
      const walletSpend = Math.max(
        0,
        round2(acc.walletGross - acc.walletRefund)
      );
      const totalSpend = Math.max(
        0,
        round2(
          acc.bankGross + acc.walletGross - (acc.bankRefund + acc.walletRefund)
        )
      );
      runningCumulative = round2(runningCumulative + totalSpend);

      spendTrend.push({
        key: cursor,
        label: formatShortDay(cursor),
        bankSpend,
        walletSpend,
        totalSpend,
        cumulativeSpend: runningCumulative,
      });

      cursor = addDaysISO(chunkEnd, 1);
    }
  }

  // 3. Category breakdown
  const catBuckets = new Map<
    string,
    SpendAccumulator & { count: number }
  >();

  for (const tx of filteredTxns) {
    if (tx.type !== "expense" && tx.type !== "refund") continue;
    const catKey = tx.category_id ?? "uncategorized";
    let bucket = catBuckets.get(catKey);
    if (!bucket) {
      bucket = { ...emptySpendAccumulator(), count: 0 };
      catBuckets.set(catKey, bucket);
    }
    addSpendTxn(bucket, tx);
    if (tx.type === "expense") bucket.count += 1;
  }

  const rawCategories: Omit<CategorySlice, "percentage">[] = [];
  for (const [catKey, acc] of catBuckets.entries()) {
    const bankAmount = Math.max(0, round2(acc.bankGross - acc.bankRefund));
    const walletAmount = Math.max(
      0,
      round2(acc.walletGross - acc.walletRefund)
    );
    const amount = Math.max(
      0,
      round2(
        acc.bankGross + acc.walletGross - (acc.bankRefund + acc.walletRefund)
      )
    );
    if (amount <= 0) continue;

    const cat = categoryMap.get(catKey);
    rawCategories.push({
      categoryId: catKey,
      name: cat?.name ?? "Uncategorized",
      color: cat?.color ?? "#64748b",
      icon: cat?.icon ?? "tag",
      amount,
      count: acc.count,
      bankAmount,
      walletAmount,
    });
  }

  rawCategories.sort((a, b) => b.amount - a.amount);
  const totalCategoryNet = round2(
    rawCategories.reduce((sum, slice) => sum + slice.amount, 0)
  );
  const categoryBreakdown: CategorySlice[] = rawCategories.map((slice) => ({
    ...slice,
    percentage:
      totalCategoryNet > 0
        ? round2((slice.amount / totalCategoryNet) * 100)
        : 0,
  }));

  // 4. Payment method breakdown
  const methodTotals = new Map<
    PaymentMethod,
    { gross: number; refund: number; count: number }
  >();
  for (const method of PAYMENT_METHODS) {
    methodTotals.set(method, { gross: 0, refund: 0, count: 0 });
  }

  for (const tx of filteredTxns) {
    const bucket = methodTotals.get(tx.payment_method);
    if (!bucket) continue;
    if (tx.type === "expense") {
      bucket.gross += tx.amount;
      bucket.count += 1;
    } else if (tx.type === "refund") {
      bucket.refund += tx.amount;
    }
  }

  const rawMethods = PAYMENT_METHODS.map((method) => {
    const bucket = methodTotals.get(method)!;
    return {
      method,
      amount: Math.max(0, round2(bucket.gross - bucket.refund)),
      count: bucket.count,
    };
  });

  const totalMethodAmount = round2(
    rawMethods.reduce((sum, item) => sum + item.amount, 0)
  );
  const paymentMethodBreakdown: PaymentMethodSlice[] = rawMethods
    .map((item) => ({
      ...item,
      percentage:
        totalMethodAmount > 0
          ? round2((item.amount / totalMethodAmount) * 100)
          : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  // 5. Top 8 expenses
  const bankLabel = primaryBank?.name ?? "Primary Bank";
  const topExpenses: TopExpenseItem[] = filteredTxns
    .filter((tx) => tx.type === "expense")
    .sort((a, b) => {
      if (b.amount !== a.amount) return b.amount - a.amount;
      return b.date.localeCompare(a.date);
    })
    .slice(0, 8)
    .map((tx) => {
      const cat = tx.category_id ? categoryMap.get(tx.category_id) : undefined;
      const wallet = tx.wallet_id ? walletMap.get(tx.wallet_id) : undefined;
      const sourceLabel =
        tx.spending_source === "wallet"
          ? (wallet?.name ?? "Spending Wallet")
          : bankLabel;
      return {
        id: tx.id,
        date: tx.date,
        amount: tx.amount,
        note: tx.note,
        categoryName: cat?.name ?? "Uncategorized",
        categoryColor: cat?.color ?? "#64748b",
        categoryIcon: cat?.icon ?? "tag",
        paymentMethod: tx.payment_method,
        sourceLabel,
        spendingSource: tx.spending_source,
        isRecurring: tx.is_recurring,
      };
    });

  return {
    range,
    bucketGranularity,
    kpis: {
      totalIncome,
      walletAllocatedIn,
      grossExpenses,
      totalRefunds,
      netExpenses,
      netSavings,
      savingsRatePct,
      dailyAvgSpend,
      transactionCount: filteredTxns.length,
      previousPeriodNetExpenses,
      spendDeltaPct,
      bankNetExpenses,
      walletNetExpenses,
      recurringBankExpenses,
      discretionaryExpenses,
    },
    cashflowSeries,
    spendTrend,
    categoryBreakdown,
    paymentMethodBreakdown,
    topExpenses,
  };
}
