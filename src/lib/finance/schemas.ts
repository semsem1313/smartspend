import { z } from "zod";
import {
  PAYMENT_METHODS,
  RECURRENCES,
  ROLLOVER_POLICIES,
  SPENDING_SOURCES,
  TRANSACTION_TYPES,
  WALLET_ENTRY_TYPES,
  WALLET_PERIODS,
} from "./types";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
const monthRegex = /^\d{4}-(0[1-9]|1[0-2])$/;
const hexColorRegex = /^#[0-9a-fA-F]{6}$/;

export const bankAccountInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Enter your primary bank or account name.")
    .max(60, "Keep the account name under 60 characters."),
  initialBalance: z
    .number({ error: "Enter a valid available balance." })
    .min(0, "Initial balance cannot be negative.")
    .max(100_000_000, "Amount is too large.")
    .transform((value) => Math.round(value * 100) / 100),
});

export type BankAccountInput = z.input<typeof bankAccountInputSchema>;

export const bankIncomeInputSchema = z
  .object({
    amount: z
      .number({ error: "Enter a valid income amount." })
      .positive("Income amount must be greater than ₹0.")
      .max(10_000_000, "Amount is too large.")
      .transform((value) => Math.round(value * 100) / 100),
    categoryId: z.uuid("Pick an income category.").nullable(),
    date: z.string().regex(isoDateRegex, "Pick a valid date."),
    paymentMethod: z.enum(PAYMENT_METHODS),
    note: z
      .string()
      .trim()
      .max(200, "Note must be 200 characters or fewer.")
      .optional()
      .transform((value) => (value && value.length > 0 ? value : null)),
    isRecurring: z.boolean().default(false),
    recurrence: z.enum(RECURRENCES).nullable().default(null),
  })
  .transform((data) => ({
    ...data,
    recurrence: data.isRecurring ? (data.recurrence ?? "monthly") : null,
  }));

export type BankIncomeInput = z.input<typeof bankIncomeInputSchema>;

export const transactionInputSchema = z
  .object({
    type: z.enum(TRANSACTION_TYPES),
    amount: z
      .number({ error: "Enter a valid amount." })
      .positive("Amount must be greater than ₹0.")
      .max(10_000_000, "Amount is too large.")
      .transform((value) => Math.round(value * 100) / 100),
    categoryId: z.uuid("Pick a category.").nullable(),
    date: z.string().regex(isoDateRegex, "Pick a valid date."),
    note: z
      .string()
      .trim()
      .max(200, "Note must be 200 characters or fewer.")
      .transform((value) => (value.length > 0 ? value : null)),
    paymentMethod: z.enum(PAYMENT_METHODS),
    spendingSource: z.enum(SPENDING_SOURCES).default("bank"),
    walletId: z.uuid("Pick a spending wallet.").nullable().default(null),
    isRecurring: z.boolean(),
    recurrence: z.enum(RECURRENCES).nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.type !== "income" && data.spendingSource === "wallet" && !data.walletId) {
      ctx.addIssue({
        code: "custom",
        path: ["walletId"],
        message: "Select a spending wallet.",
      });
    }
  })
  .transform((data) => {
    const effectiveSource = data.type === "income" ? "bank" : data.spendingSource;
    return {
      ...data,
      spendingSource: effectiveSource,
      walletId: effectiveSource === "wallet" ? data.walletId : null,
      recurrence: data.isRecurring ? (data.recurrence ?? "monthly") : null,
    };
  });

export type TransactionInput = z.input<typeof transactionInputSchema>;
export type TransactionValues = z.output<typeof transactionInputSchema>;

export const categoryInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Category name is required.")
    .max(40, "Keep the name under 40 characters."),
  type: z.enum(["expense", "income"] as const),
  icon: z.string().min(1).max(40),
  color: z.string().regex(hexColorRegex, "Pick a valid colour."),
});

export type CategoryInput = z.input<typeof categoryInputSchema>;

export const walletInputSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Wallet name is required.")
      .max(40, "Keep the wallet name under 40 characters."),
    description: z
      .string()
      .trim()
      .max(160, "Description must be 160 characters or fewer.")
      .optional()
      .transform((value) => (value && value.length > 0 ? value : null)),
    budgetPeriod: z.enum(WALLET_PERIODS),
    periodDays: z
      .number({ error: "Enter valid period days." })
      .int("Period days must be a whole number.")
      .min(1, "Period must be at least 1 day.")
      .max(365, "Period cannot exceed 365 days.")
      .nullable()
      .default(null),
    periodStartDate: z.string().regex(isoDateRegex, "Pick a valid start date."),
    spendingLimit: z
      .number({ error: "Enter a valid spending limit." })
      .positive("Spending limit must be greater than ₹0.")
      .max(10_000_000, "Spending limit is too large.")
      .transform((value) => Math.round(value * 100) / 100),
    targetBalance: z
      .number({ error: "Enter a valid target balance." })
      .min(0, "Target balance cannot be negative.")
      .max(10_000_000, "Target balance is too large.")
      .nullable()
      .default(null)
      .transform((value) =>
        value === null ? null : Math.round(value * 100) / 100
      ),
    rolloverPolicy: z.enum(ROLLOVER_POLICIES).default("carry_full"),
    rolloverPercent: z
      .number()
      .int()
      .min(0, "Rollover % must be between 0 and 100.")
      .max(100, "Rollover % must be between 0 and 100.")
      .default(100),
    color: z
      .string()
      .regex(hexColorRegex, "Pick a valid colour.")
      .default("#10b981"),
    initialAllocation: z
      .number({ error: "Enter a valid starting allocation." })
      .min(0, "Initial allocation cannot be negative.")
      .max(10_000_000, "Allocation is too large.")
      .optional()
      .transform((value) =>
        value === undefined ? 0 : Math.round(value * 100) / 100
      ),
  })
  .superRefine((data, ctx) => {
    if (data.budgetPeriod === "custom" && !data.periodDays) {
      ctx.addIssue({
        code: "custom",
        path: ["periodDays"],
        message: "Enter the number of days for a custom cycle.",
      });
    }
  })
  .transform((data) => ({
    ...data,
    periodDays: data.budgetPeriod === "custom" ? data.periodDays : null,
    rolloverPercent:
      data.rolloverPolicy === "reset"
        ? 0
        : data.rolloverPolicy === "carry_full"
          ? 100
          : data.rolloverPercent,
  }));

export type WalletInput = z.input<typeof walletInputSchema>;

export const walletEntryInputSchema = z
  .object({
    walletId: z.uuid("Pick a wallet."),
    entryType: z.enum(WALLET_ENTRY_TYPES),
    amount: z
      .number({ error: "Enter a valid amount." })
      .refine((v) => Number.isFinite(v) && v !== 0, {
        message: "Amount cannot be ₹0.",
      })
      .refine((v) => Math.abs(v) <= 10_000_000, {
        message: "Amount is too large.",
      })
      .transform((value) => Math.round(value * 100) / 100),
    date: z.string().regex(isoDateRegex, "Pick a valid date."),
    note: z
      .string()
      .trim()
      .max(200, "Note must be 200 characters or fewer.")
      .optional()
      .transform((value) => (value && value.length > 0 ? value : null)),
  })
  .superRefine((data, ctx) => {
    if (data.entryType !== "adjustment" && data.amount <= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["amount"],
        message: "Transfer amount must be greater than ₹0.",
      });
    }
  });

export type WalletEntryInput = z.input<typeof walletEntryInputSchema>;

export const categoryBudgetInputSchema = z.object({
  categoryId: z.uuid("Pick an expense category."),
  month: z.string().regex(monthRegex, "Pick a valid month (YYYY-MM)."),
  amount: z
    .number({ error: "Enter a valid monthly budget amount." })
    .positive("Monthly budget must be greater than ₹0.")
    .max(10_000_000, "Amount is too large.")
    .transform((value) => Math.round(value * 100) / 100),
  alertThresholdPct: z
    .number({ error: "Enter a valid threshold percentage." })
    .int("Threshold must be a whole number.")
    .min(50, "Alert threshold must be at least 50%.")
    .max(100, "Alert threshold cannot exceed 100%.")
    .default(80),
});

export type CategoryBudgetInput = z.input<typeof categoryBudgetInputSchema>;

export const copyMonthBudgetsSchema = z
  .object({
    sourceMonth: z.string().regex(monthRegex, "Invalid source month."),
    targetMonth: z.string().regex(monthRegex, "Invalid target month."),
  })
  .refine((data) => data.sourceMonth !== data.targetMonth, {
    message: "Source and target months must be different.",
  });

export type CopyMonthBudgetsInput = z.input<typeof copyMonthBudgetsSchema>;
