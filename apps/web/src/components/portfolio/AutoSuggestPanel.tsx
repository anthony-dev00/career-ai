"use client";

import { useState, useTransition } from "react";
import { Pill, Button, Spinner, View } from "@instructure/ui";
import { Sparkles, Plus, Check, BarChart2 } from "lucide-react";
import { addPortfolioItem } from "@/lib/portfolio/actions";
import type { PortfolioSuggestion } from "@/lib/portfolio/types";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { PortfolioCard, DashboardCardHeading } from "./portfolio-card-primitives";

interface AutoSuggestPanelProps {
  suggestions: PortfolioSuggestion[];
  onItemAdded?: () => void;
}

export function AutoSuggestPanel({ suggestions, onItemAdded }: AutoSuggestPanelProps) {
  const [added, setAdded] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();
  const [loadingId, setLoadingId] = useState<string | null>(null);

  const handleAdd = (suggestion: PortfolioSuggestion) => {
    const key = suggestion.sourceId;
    setLoadingId(key);
    startTransition(async () => {
      try {
        const result = await addPortfolioItem(suggestion);
        if (result.ok) {
          setAdded((prev) => new Set(prev).add(key));
          toast.success(`"${suggestion.title}" added to your portfolio`);
          onItemAdded?.();
        } else {
          toast.error(result.error ?? "Failed to add item");
        }
      } catch {
        toast.error("An unexpected error occurred");
      } finally {
        setLoadingId(null);
      }
    });
  };

  const available = suggestions.filter((s) => !s.alreadyAdded && !added.has(s.sourceId));

  if (suggestions.length === 0) return null;

  return (
    <PortfolioCard>
      <DashboardCardHeading
        icon={Sparkles}
        title="Suggested for You"
        description="Based on your highest scores and recent activity"
      />

      <View as="div" padding="medium" className="space-y-2">
        {available.map((s) => {
          const isAdded = s.alreadyAdded || added.has(s.sourceId);
          const isLoading = loadingId === s.sourceId && pending;

          return (
            <div
              key={s.sourceId}
              className={cn(
                "flex items-center justify-between gap-3 rounded-lg bg-slate-50 p-3 transition-opacity",
                isAdded && "opacity-60"
              )}
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[14px] font-medium text-slate-700 truncate">
                    {s.title}
                  </span>
                  <Pill>{s.itemType.replace(/_/g, " ")}</Pill>
                </div>
                <div className="flex items-center gap-3 mt-0.5">
                  {s.previewSnippet && (
                    <p className="text-[12px] text-slate-500 truncate max-w-50">
                      {s.previewSnippet}
                    </p>
                  )}
                  {s.sourceScore != null && (
                    <span className="flex items-center gap-1 text-[12px] text-slate-500 shrink-0">
                      <BarChart2 className="h-3 w-3" />
                      {s.sourceScore.toFixed(0)}%
                    </span>
                  )}
                </div>
              </div>

              <Button
                size="small"
                color={isAdded ? "secondary" : "primary"}
                interaction={isAdded || isLoading ? "disabled" : "enabled"}
                onClick={() => handleAdd(s)}
                renderIcon={
                  isLoading ? (
                    <Spinner size="x-small" renderTitle="Adding" />
                  ) : isAdded ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Plus className="h-3.5 w-3.5" />
                  )
                }
              >
                {isLoading ? "Adding…" : isAdded ? "Added" : "Add"}
              </Button>
            </div>
          );
        })}

        {available.length === 0 && suggestions.length > 0 && (
          <p className="text-[12px] text-slate-500 text-center py-2">
            All suggestions have been added
          </p>
        )}
      </View>
    </PortfolioCard>
  );
}
