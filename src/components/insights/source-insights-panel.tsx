"use client";

import { useRef, useState, type FormEvent } from "react";
import {
  Building2,
  Layers,
  Loader2,
  RotateCcw,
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
  geminiConfigured: boolean;
}

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  source?: string;
  model?: string;
  followUps?: string[];
}

const SAMPLE_PROMPTS: Record<InsightScope, string[]> = {
  wallet: [
    "What percentage of my weekly wallet budget have I spent?",
    "How can I save ₹100+ from my wallet microtransactions?",
    "Which payment mode do I use most for wallet spends?",
  ],
  bank: [
    "How much are my monthly recurring subscriptions?",
    "Can my current bank balance cover upcoming recurring payments?",
    "What are my top bank expense categories this month?",
  ],
  consolidated: [
    "Which monthly category budgets need attention right now?",
    "How much did I spend overall excluding wallet transfers?",
    "What is my savings rate this month?",
  ],
};

export function SourceInsightsPanel({
  walletInsights,
  bankInsights,
  consolidatedInsights,
  activeWallets,
  geminiConfigured,
}: SourceInsightsPanelProps) {
  const [scope, setScope] = useState<InsightScope>("wallet");
  const [selectedWalletId, setSelectedWalletId] = useState<string>("all");
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [previousInteractionId, setPreviousInteractionId] = useState<
    string | null
  >(null);
  const [loading, setLoading] = useState(false);
  const nextIdRef = useRef(0);

  function nextMsgId(prefix: string): string {
    nextIdRef.current += 1;
    return `${prefix}-${nextIdRef.current}`;
  }

  function resetChat() {
    setMessages([]);
    setPreviousInteractionId(null);
    setQuestion("");
  }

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
    if (clean.length < 2 || loading) return;

    const userMsg: ChatMessage = {
      id: nextMsgId("u"),
      role: "user",
      text: clean,
    };
    setMessages((prev) => [...prev, userMsg]);
    setQuestion("");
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
          previousInteractionId: previousInteractionId ?? undefined,
        }),
      });
      const json = (await res.json()) as {
        answer?: string;
        source?: string;
        model?: string;
        interactionId?: string | null;
        suggestedFollowUps?: string[];
        error?: string;
      };
      if (!res.ok || !json.answer) {
        toast.error(json.error ?? "Could not generate answer right now.");
      } else {
        setPreviousInteractionId(json.interactionId ?? null);
        setMessages((prev) => [
          ...prev,
          {
            id: nextMsgId("a"),
            role: "assistant",
            text: json.answer!,
            source: json.source,
            model: json.model,
            followUps: json.suggestedFollowUps,
          },
        ]);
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

  const lastMessage = messages[messages.length - 1];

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
                  resetChat();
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
            onChange={(e) => {
              setSelectedWalletId(e.target.value);
              resetChat();
            }}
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
        <CardHeader className="flex flex-col gap-2 pb-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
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
              <Badge
                variant="outline"
                className={cn(
                  "text-[10px] font-semibold",
                  geminiConfigured
                    ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                    : "border-slate-200 bg-slate-50 text-slate-600"
                )}
              >
                {geminiConfigured
                  ? "Gemini 4 Hydrogen"
                  : "Smart Analytics Mode"}
              </Badge>
            </div>
            <CardDescription className="mt-1">
              {scope === "wallet"
                ? "Analyzes everyday wallet spends separately from recurring bank deductions."
                : scope === "bank"
                  ? "Focuses strictly on Primary Bank cashflow, subscriptions, and recurring bills."
                  : "Combines bank, wallets, reports, and monthly budgets with transfers strictly excluded."}
              {!geminiConfigured ? (
                <span className="ml-1 text-slate-500">
                  Add <code className="text-[11px]">GEMINI_API_KEY</code> in{" "}
                  <code className="text-[11px]">.env.local</code> to enable
                  Gemini 4 multi-turn Q&amp;A.
                </span>
              ) : null}
            </CardDescription>
          </div>

          {messages.length > 0 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={resetChat}
              className="shrink-0 gap-1.5 bg-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New Chat
            </Button>
          ) : null}
        </CardHeader>

        <CardContent className="space-y-4">
          {messages.length > 0 ? (
            <div className="max-h-96 space-y-3 overflow-y-auto rounded-xl border border-emerald-100 bg-white/80 p-3">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={cn(
                    "flex flex-col",
                    msg.role === "user" ? "items-end" : "items-start"
                  )}
                >
                  <div
                    className={cn(
                      "max-w-[90%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-line",
                      msg.role === "user"
                        ? "bg-emerald-600 text-white"
                        : "border border-slate-200 bg-white text-slate-800"
                    )}
                  >
                    {msg.role === "assistant" ? (
                      <div className="mb-1 flex items-center justify-between gap-3">
                        <span className="text-[11px] font-semibold text-emerald-700">
                          SmartSpend AI
                        </span>
                        {msg.source ? (
                          <Badge variant="outline" className="text-[10px]">
                            {msg.source === "gemini"
                              ? "Gemini 4"
                              : "Analytics Engine"}
                          </Badge>
                        ) : null}
                      </div>
                    ) : null}
                    {msg.text}
                  </div>
                </div>
              ))}
              {loading ? (
                <div className="flex items-center gap-2 px-2 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-emerald-600" />
                  Thinking with your live financial snapshot...
                </div>
              ) : null}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="flex gap-2">
            <Input
              placeholder={
                messages.length > 0
                  ? "Ask a follow-up question..."
                  : "Ask a question about this spending source..."
              }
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
            {(lastMessage?.role === "assistant" &&
            lastMessage.followUps &&
            lastMessage.followUps.length > 0
              ? lastMessage.followUps
              : SAMPLE_PROMPTS[scope]
            ).map((sample) => (
              <button
                key={sample}
                type="button"
                disabled={loading}
                onClick={() => void askQuestion(sample)}
                className="cursor-pointer rounded-full border border-slate-200 bg-white px-3 py-1 text-xs text-slate-600 transition-colors hover:border-emerald-300 hover:text-emerald-700 disabled:opacity-50"
              >
                {sample}
              </button>
            ))}
          </div>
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
