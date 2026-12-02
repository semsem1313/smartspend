"use client";

import { useState, type FormEvent } from "react";
import {
  Building2,
  Layers,
  Loader2,
  Send,
  Sparkles,
  Wallet as WalletIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import type { InsightItem, InsightScope } from "@/lib/finance/insights-engine";
import type { Wallet } from "@/lib/finance/types";
import { cn } from "@/lib/utils";

interface SourceInsightsPanelProps {
  walletInsights: InsightItem[];
  bankInsights: InsightItem[];
  consolidatedInsights: InsightItem[];
  activeWallets: Wallet[];
}

const SAMPLE_PROMPTS: Record<InsightScope, string[]> = {
  wallet: [
    "What percentage of my weekly wallet budget have I spent?",
    "How can I save ₹100+ from my wallet microtransactions?",
    "Will my wallet run out before this period ends?",
  ],
  bank: [
    "How much are my monthly recurring subscriptions?",
    "Can my current bank balance cover upcoming recurring payments?",
    "Which recurring bank expenses take the largest share?",
  ],
  consolidated: [
    "How much did I spend overall excluding wallet transfers?",
    "How does my wallet spending compare with bank spending?",
  ],
};

export function SourceInsightsPanel({
  walletInsights,
  bankInsights,
  consolidatedInsights,
  activeWallets,
}: SourceInsightsPanelProps) {
  const [scope, setScope] = useState<InsightScope>("wallet");
  const [selectedWalletId, setSelectedWalletId] = useState<string>("all");
  const [question, setQuestion] = useState("");
  const [answer, setAnswer] = useState<string | null>(null);
  const [answerSource, setAnswerSource] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const visibleInsights =
    scope === "wallet"
      ? selectedWalletId === "all"
        ? walletInsights
        : walletInsights.filter(
            (i) => !i.walletId || i.walletId === selectedWalletId
          )
      : scope === "bank"
        ? bankInsights
        : consolidatedInsights;

  async function askQuestion(promptText: string) {
    const clean = promptText.trim();
    if (clean.length < 2) return;

    setLoading(true);
    try {
      const res = await fetch("/api/ai/insights", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: clean,
          scope,
          walletId:
            scope === "wallet" && selectedWalletId !== "all"
              ? selectedWalletId
              : undefined,
        }),
      });
      const json = (await res.json()) as {
        answer?: string;
        source?: string;
        error?: string;
      };
      if (!res.ok || !json.answer) {
        toast.error(json.error ?? "Could not generate answer right now.");
      } else {
        setAnswer(json.answer);
        setAnswerSource(json.source ?? null);
      }
    } catch {
      toast.error("Network error while fetching insights.");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    void askQuestion(question);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 bg-white p-1">
          {(
            [
              {
                id: "wallet",
                label: "Wallet Spending",
                icon: WalletIcon,
              },
              {
                id: "bank",
                label: "Bank & Recurring",
                icon: Building2,
              },
              {
                id: "consolidated",
                label: "Consolidated",
                icon: Layers,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setScope(tab.id);
                  setAnswer(null);
                }}
                className={cn(
                  "flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:text-sm",
                  scope === tab.id
                    ? "bg-emerald-600 text-white"
                    : "text-slate-600 hover:text-slate-900"
                )}
              >
                <Icon className="h-4 w-4" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {scope === "wallet" && activeWallets.length > 0 ? (
          <select
            value={selectedWalletId}
            onChange={(e) => setSelectedWalletId(e.target.value)}
            aria-label="Filter insights by wallet"
            className="h-10 rounded-lg border border-input bg-white px-3 text-sm outline-none focus-visible:border-ring"
          >
            <option value="all">All active wallets</option>
            {activeWallets.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </select>
        ) : null}
      </div>

      <Card className="border-emerald-200 bg-gradient-to-br from-emerald-50/60 to-white">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-600" />
            <CardTitle className="text-base font-semibold">
              Ask SmartSpend AI (
              {scope === "wallet"
                ? "Wallet-Scoped"
                : scope === "bank"
                  ? "Bank & Recurring-Scoped"
                  : "Consolidated Overview"}
              )
            </CardTitle>
          </div>
          <CardDescription>
            {scope === "wallet"
              ? "Analyzes everyday wallet spends separately from recurring bank deductions."
              : scope === "bank"
                ? "Focuses strictly on Primary Bank cashflow, subscriptions, and recurring bills."
                : "Combines bank and wallet spending with transfers strictly excluded."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <form onSubmit={handleSubmit} className="flex gap-2">
            <Input
              placeholder="Ask a question about this spending source..."
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              className="h-10 bg-white"
            />
            <Button
              type="submit"
              disabled={loading || question.trim().length < 2}
              className="h-10 cursor-pointer bg-emerald-600 px-4 text-white hover:bg-emerald-700"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              Ask
            </Button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_PROMPTS[scope].map((sample) => (
              <button
                key={sample}
                type="button"
                onClick={() => {
                  setQuestion(sample);
                  void askQuestion(sample);
                }}
                className="cursor-pointer rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-600 hover:border-emerald-300 hover:text-emerald-700"
              >
                {sample}
              </button>
            ))}
          </div>

          {answer ? (
            <div className="rounded-xl border border-emerald-200 bg-white p-4 text-sm leading-relaxed text-slate-800 whitespace-pre-line">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-700">
                  SmartSpend Answer
                </span>
                {answerSource ? (
                  <Badge variant="outline" className="text-[10px]">
                    {answerSource === "gemini"
                      ? "Gemini Grounded"
                      : "Analytics Engine"}
                  </Badge>
                ) : null}
              </div>
              {answer}
            </div>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        {visibleInsights.map((insight) => (
          <Card key={insight.id} className="border-slate-200/80 bg-white">
            <CardHeader className="pb-2">
              <div className="flex items-start justify-between gap-2">
                <CardTitle className="text-sm font-semibold text-slate-900">
                  {insight.title}
                </CardTitle>
                {insight.metric ? (
                  <Badge
                    variant="secondary"
                    className={cn(
                      "shrink-0 text-[11px]",
                      insight.severity === "warning"
                        ? "bg-amber-100 text-amber-800"
                        : insight.severity === "positive"
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-slate-100 text-slate-700"
                    )}
                  >
                    {insight.metric}
                  </Badge>
                ) : null}
              </div>
            </CardHeader>
            <CardContent>
              <p className="text-sm leading-relaxed text-slate-600">
                {insight.message}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
