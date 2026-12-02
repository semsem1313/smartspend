import type { Metadata } from "next";
import { SetupBanner } from "@/components/auth/setup-banner";
import { SignupForm } from "@/components/auth/signup-form";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export const metadata: Metadata = {
  title: "Sign up — SmartSpend",
};

export default function SignupPage() {
  const configured = isSupabaseConfigured();

  return (
    <Card className="border-slate-200/80 bg-white shadow-lg shadow-slate-200/50">
      <CardHeader className="space-y-1 pb-2 text-center">
        <CardTitle className="text-2xl font-bold tracking-tight text-slate-900">
          Create your account
        </CardTitle>
        <CardDescription className="text-slate-500">
          Start tracking UPI spends, mess bills, and monthly savings in seconds.
        </CardDescription>
      </CardHeader>
      <CardContent className="pt-2">
        <SetupBanner configured={configured} />
        <SignupForm configured={configured} />
      </CardContent>
    </Card>
  );
}
