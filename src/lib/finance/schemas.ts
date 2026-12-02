import { z } from "zod";
import {
  PAYMENT_METHODS,
  RECURRENCES,
  TRANSACTION_TYPES,
} from "./types";

export const transactionInputSchema = z
  .object({
    type: z.enum(TRANSACTION_TYPES),
    amount: z
      .number({ error: "Enter a valid amount." })
      .positive("Amount must be greater than ₹0.")
      .max(10_000_000, "Amount is too large.")
      .transform((value) => Math.round(value * 100) / 100),
    categoryId: z.uuid("Pick a category.").nullable(),
    date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a valid date."),
    note: z
      .string()
      .trim()
      .max(200, "Note must be 200 characters or fewer.")
      .transform((value) => (value.length > 0 ? value : null)),
    paymentMethod: z.enum(PAYMENT_METHODS),
    isRecurring: z.boolean(),
    recurrence: z.enum(RECURRENCES).nullable(),
  })
  .transform((data) => ({
    ...data,
    recurrence: data.isRecurring ? (data.recurrence ?? "monthly") : null,
  }));

export type TransactionInput = z.input<typeof transactionInputSchema>;
export type TransactionValues = z.output<typeof transactionInputSchema>;

export const categoryInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, "Category name is required.")
    .max(40, "Keep the name under 40 characters."),
  type: z.enum(TRANSACTION_TYPES),
  icon: z.string().min(1).max(40),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a valid colour."),
});

export type CategoryInput = z.input<typeof categoryInputSchema>;
