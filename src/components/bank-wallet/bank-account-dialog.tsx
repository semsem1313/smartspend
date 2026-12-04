"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { updatePrimaryBank } from "@/app/(app)/bank-wallet/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bankAccountInputSchema } from "@/lib/finance/schemas";
import type { BankAccount } from "@/lib/finance/types";

interface BankAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bank: BankAccount;
}

export function BankAccountDialog({
  open,
  onOpenChange,
  bank,
}: BankAccountDialogProps) {
  const [name, setName] = useState(bank.name);
  const [initialBalance, setInitialBalance] = useState(
    String(bank.initial_balance)
  );
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const parsed = bankAccountInputSchema.safeParse({
      name,
      initialBalance:
        initialBalance.trim() === "" ? Number.NaN : Number(initialBalance),
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your bank details.");
      return;
    }

    setError(null);
    startTransition(async () => {
      const res = await updatePrimaryBank(bank.id, {
        name: parsed.data.name,
        initialBalance: parsed.data.initialBalance,
      });
      if (res.ok) {
        toast.success(`Updated ${res.data.name}`);
        onOpenChange(false);
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">
            Edit Primary Bank Account
          </DialogTitle>
          <DialogDescription>
            Update your bank label or opening balance. Opening balance is not
            counted as monthly income.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="space-y-1.5">
            <Label htmlFor="edit-bank-name">Bank / Account Name</Label>
            <Input
              id="edit-bank-name"
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-10"
              autoFocus
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="edit-bank-balance">Initial Balance (₹)</Label>
            <Input
              id="edit-bank-balance"
              type="number"
              step="0.01"
              min="0"
              value={initialBalance}
              onChange={(e) => setInitialBalance(e.target.value)}
              className="h-10 text-base font-semibold"
            />
          </div>

          {error ? <p className="text-xs text-red-600">{error}</p> : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="h-10 cursor-pointer"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isPending}
              className="h-10 cursor-pointer bg-emerald-600 px-5 text-white hover:bg-emerald-700"
            >
              {isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save changes"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
