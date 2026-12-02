"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AlertCircle, Loader2 } from "lucide-react";
import { loginAction } from "@/app/auth/actions";
import { GoogleAuthButton } from "@/components/auth/google-auth-button";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";

interface LoginFormProps {
  configured: boolean;
  initialError?: string;
}

export function LoginForm({ configured, initialError }: LoginFormProps) {
  const [state, formAction, isPending] = useActionState(loginAction, null);
  const errorMessage = state?.error ?? initialError;

  return (
    <div className="space-y-5">
      {errorMessage ? (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      ) : null}

      <form action={formAction} className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="email">Email</Label>
          <Input
            id="email"
            name="email"
            type="email"
            placeholder="you@college.edu"
            autoComplete="email"
            required
            className="h-10"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="password">Password</Label>
          <Input
            id="password"
            name="password"
            type="password"
            placeholder="••••••••"
            autoComplete="current-password"
            minLength={6}
            required
            className="h-10"
          />
        </div>

        <Button
          type="submit"
          size="lg"
          disabled={isPending}
          className="h-10 w-full cursor-pointer bg-emerald-600 font-medium text-white hover:bg-emerald-700"
        >
          {isPending ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Logging in...</span>
            </>
          ) : (
            "Log in"
          )}
        </Button>
      </form>

      <div className="relative flex items-center py-1">
        <Separator className="flex-1" />
        <span className="px-3 text-xs font-medium uppercase tracking-wider text-slate-400">
          or
        </span>
        <Separator className="flex-1" />
      </div>

      <GoogleAuthButton configured={configured} />

      <p className="text-center text-sm text-slate-600">
        New to SmartSpend?{" "}
        <Link
          href="/signup"
          className="font-semibold text-emerald-600 hover:text-emerald-700 hover:underline"
        >
          Create a free account
        </Link>
      </p>
    </div>
  );
}
