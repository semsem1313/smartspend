"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Building2, CheckCircle2, Loader2, Lock, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { setupPrimaryBank } from "@/app/(app)/bank-wallet/actions";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { bankAccountInputSchema } from "@/lib/finance/schemas";

const PRESET_BANKS = [
  "HDFC Bank",
  "SBI",
  "ICICI Bank",
  "Axis Bank",
  "Google Pay Bank",
];

export function PrimaryBankSetupCard() {
  const [name, setName] = useState("");
  const [initialBalance, setInitialBalance] = useState("0");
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
      const res = await setupPrimaryBank({
        name: parsed.data.name,
        initialBalance: parsed.data.initialBalance,
      });
      if (res.ok) {
        toast.success(
          `${res.data.name} configured! You can now add income and create spending wallets.`
        );
      } else {
        toast.error(res.error);
      }
    });
  }

  return (
    <div className="space-y-6">
      <Card className="border-emerald-200 bg-gradient-to-br from-emerald-50/70 via-white to-white shadow-sm">
        <CardHeader>
          <div className="flex items-start gap-3">
            <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
              <Building2 className="h-5 w-5" />
            </span>
            <div>
              <CardTitle className="text-xl font-bold text-slate-900">
                Step 1: Set up your Primary Bank Account
              </CardTitle>
              <CardDescription className="mt-1 text-slate-600">
                Your primary bank is the source of funds for all virtual
                spending wallets and recurring bills (like Spotify, Netflix, or
                rent). Establish your bank account first to unlock wallets.
              </CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div className="space-y-2">
              <Label htmlFor="bank-setup-name">Bank or Account Name</Label>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_BANKS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setName(preset)}
                    className="cursor-pointer rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-medium text-slate-700 transition hover:border-emerald-400 hover:text-emerald-700"
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <Input
                id="bank-setup-name"
                placeholder="e.g. HDFC Savings (GPay), SBI Student Account"
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-11 bg-white"
                autoFocus
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="bank-setup-balance">
                Initial Available Balance (₹)
              </Label>
              <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-base font-semibold text-slate-400">
                  ₹
                </span>
                <Input
                  id="bank-setup-balance"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0"
                  value={initialBalance}
                  onChange={(e) => setInitialBalance(e.target.value)}
                  className="h-11 bg-white pl-8 text-lg font-semibold"
                />
              </div>
              <p className="text-xs text-slate-500">
                Enter what is currently sitting in your bank account (or ₹0 if
                you want to record new income right after). Opening balance is
                tracked as starting funds and is{" "}
                <strong>not</strong> counted as monthly income.
              </p>
            </div>

            {error ? (
              <p role="alert" className="text-sm font-medium text-red-600">
                {error}
              </p>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <span>Private to your account with row-level security</span>
              </div>
              <Button
                type="submit"
                disabled={isPending}
                className="h-11 cursor-pointer bg-emerald-600 px-6 font-semibold text-white hover:bg-emerald-700"
              >
                {isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving bank setup...
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    Save &amp; Unlock Wallets
                  </>
                )}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card className="border-dashed border-slate-300 bg-slate-50/70">
        <CardHeader>
          <div className="flex items-center gap-2.5 text-slate-700">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-slate-200 text-slate-600">
              <Lock className="h-4 w-4" />
            </span>
            <div>
              <CardTitle className="text-base font-semibold text-slate-800">
                Virtual Spending Wallets (Locked until Bank Setup)
              </CardTitle>
              <CardDescription className="text-slate-600">
                A spending wallet draws its allocation directly from your
                Primary Bank balance so SmartSpend can guarantee you never
                allocate money you don&apos;t have. Complete Step 1 above to
                unlock wallet creation.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
      </Card>
    </div>
  );
}
