"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Loader2, Lock, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createCategory, deleteCategory } from "@/app/(app)/transactions/actions";
import { CategoryIcon } from "@/components/transactions/category-icon";
import { CategoryIconBadge } from "@/components/transactions/category-icon-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  CATEGORY_COLORS,
  CATEGORY_ICON_NAMES,
} from "@/lib/finance/category-icons";
import type { Category, TransactionType } from "@/lib/finance/types";
import { cn } from "@/lib/utils";

interface CategoryManagerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  categories: Category[];
}

export function CategoryManagerDialog({
  open,
  onOpenChange,
  categories,
}: CategoryManagerDialogProps) {
  const [tab, setTab] = useState<TransactionType>("expense");
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("tag");
  const [color, setColor] = useState(CATEGORY_COLORS[0]);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const visible = categories.filter((c) => c.type === tab);
  const defaults = visible.filter((c) => c.user_id === null);
  const custom = visible.filter((c) => c.user_id !== null);

  function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!name.trim()) {
      toast.error("Give your category a name.");
      return;
    }

    startTransition(async () => {
      const result = await createCategory({ name, type: tab, icon, color });
      if (result.ok) {
        toast.success(`"${result.data.name}" added`);
        setName("");
      } else {
        toast.error(result.error);
      }
    });
  }

  function handleDelete(category: Category) {
    if (confirmingId !== category.id) {
      setConfirmingId(category.id);
      return;
    }

    startTransition(async () => {
      const result = await deleteCategory(category.id);
      setConfirmingId(null);
      if (result.ok) {
        toast.success(`"${category.name}" deleted`);
      } else {
        toast.error(result.error);
      }
    });
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">Manage categories</DialogTitle>
          <DialogDescription>
            Built-in categories are shared defaults. Add your own for anything
            unique to your campus life.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
          {(["expense", "income"] as const).map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => {
                setTab(option);
                setConfirmingId(null);
              }}
              className={cn(
                "h-9 cursor-pointer rounded-lg text-sm font-semibold capitalize transition-colors",
                tab === option
                  ? "bg-white text-slate-900 shadow-sm"
                  : "text-slate-500 hover:text-slate-800"
              )}
            >
              {option} categories
            </button>
          ))}
        </div>

        <form
          onSubmit={handleCreate}
          className="space-y-3 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/40 p-3"
        >
          <div className="space-y-1.5">
            <Label htmlFor="category-name">New {tab} category</Label>
            <div className="flex gap-2">
              <Input
                id="category-name"
                placeholder={tab === "expense" ? "e.g. Gym, Fest tickets" : "e.g. Tutoring"}
                maxLength={40}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-10"
              />
              <Button
                type="submit"
                disabled={isPending}
                className="h-10 cursor-pointer bg-emerald-600 px-4 text-white hover:bg-emerald-700"
              >
                {isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Add
              </Button>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-500">Icon</span>
            <div className="flex flex-wrap gap-1.5">
              {CATEGORY_ICON_NAMES.map((iconName) => (
                <button
                  key={iconName}
                  type="button"
                  onClick={() => setIcon(iconName)}
                  aria-label={iconName}
                  aria-pressed={icon === iconName}
                  className={cn(
                    "flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border transition-colors",
                    icon === iconName
                      ? "border-emerald-500 bg-white text-emerald-700"
                      : "border-transparent text-slate-500 hover:bg-white"
                  )}
                >
                  <CategoryIcon name={iconName} className="h-4 w-4" />
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-medium text-slate-500">Colour</span>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_COLORS.map((swatch) => (
                <button
                  key={swatch}
                  type="button"
                  onClick={() => setColor(swatch)}
                  aria-label={`Colour ${swatch}`}
                  aria-pressed={color === swatch}
                  className={cn(
                    "h-6 w-6 cursor-pointer rounded-full ring-offset-2 transition",
                    color === swatch ? "ring-2 ring-slate-900" : ""
                  )}
                  style={{ backgroundColor: swatch }}
                />
              ))}
            </div>
          </div>
        </form>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Your categories
          </p>
          {custom.length === 0 ? (
            <p className="rounded-lg bg-slate-50 px-3 py-2.5 text-sm text-slate-500">
              No custom {tab} categories yet.
            </p>
          ) : (
            <ul className="space-y-1.5">
              {custom.map((category) => (
                <li
                  key={category.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-slate-100 px-3 py-2"
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <CategoryIconBadge
                      icon={category.icon}
                      color={category.color}
                      size="sm"
                    />
                    <span className="truncate text-sm font-medium text-slate-800">
                      {category.name}
                    </span>
                  </span>
                  <Button
                    type="button"
                    variant={confirmingId === category.id ? "destructive" : "ghost"}
                    size="sm"
                    disabled={isPending}
                    onClick={() => handleDelete(category)}
                    className="cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {confirmingId === category.id ? "Confirm" : "Delete"}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {confirmingId ? (
            <p className="text-xs text-amber-700">
              Transactions in this category will be kept but marked as
              Uncategorised.
            </p>
          ) : null}
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Built-in
          </p>
          <ul className="grid gap-1.5 sm:grid-cols-2">
            {defaults.map((category) => (
              <li
                key={category.id}
                className="flex items-center gap-2.5 rounded-lg bg-slate-50 px-3 py-2"
              >
                <CategoryIconBadge
                  icon={category.icon}
                  color={category.color}
                  size="sm"
                />
                <span className="min-w-0 flex-1 truncate text-sm text-slate-700">
                  {category.name}
                </span>
                <Lock className="h-3 w-3 shrink-0 text-slate-300" />
              </li>
            ))}
          </ul>
        </div>
      </DialogContent>
    </Dialog>
  );
}
