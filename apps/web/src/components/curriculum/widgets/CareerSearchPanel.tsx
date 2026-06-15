"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Search,
  TrendingUp,
  Minus,
  TrendingDown,
  ChevronRight,
  X,
  Loader2,
  BookOpen,
  BarChart2,
  Plus,
  Check,
} from "lucide-react";
import {
  Button,
  IconButton,
  Pill,
  ScreenReaderContent,
  SimpleSelect,
  TextInput,
} from "@instructure/ui";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { cn } from "@/lib/utils";
import { CAREER_CLUSTERS } from "@/lib/career/types";
import type { CareerSerialized, CareerSearchResponse } from "@/lib/career/types";
import { useLessonWorkspace } from "@/components/providers/lesson-workspace-provider";
import { CareerDetailCard } from "./CareerDetailCard";
import { CareerComparison } from "./CareerComparison";

// ─── Constants ────────────────────────────────────────────────

const MAX_COMPARISON = 4;

// ─── Types ────────────────────────────────────────────────────

interface CareerSearchPanelProps {
  classId: string;
  lessonId: string;
}

type GrowthOutlook = "faster" | "average" | "slower" | null;

// ─── Helpers ──────────────────────────────────────────────────

function parseGrowthOutlook(outlook: string | null): GrowthOutlook {
  if (!outlook) return null;
  const lower = outlook.toLowerCase();
  if (lower.includes("much faster") || lower.includes("faster")) return "faster";
  if (lower.includes("decline") || lower.includes("slower")) return "slower";
  return "average";
}

function formatSalary(salary: number | null): string {
  if (salary == null) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(salary);
}

const GROWTH_CONFIG = {
  faster: {
    icon: TrendingUp,
    className: "text-emerald-500",
    label: "Faster than average",
  },
  average: {
    icon: Minus,
    className: "text-amber-500",
    label: "Average growth",
  },
  slower: {
    icon: TrendingDown,
    className: "text-red-500",
    label: "Slower than average",
  },
} satisfies Record<
  NonNullable<GrowthOutlook>,
  { icon: React.ElementType; className: string; label: string }
>;

function GrowthIcon({ outlook }: { outlook: string | null }) {
  const key = parseGrowthOutlook(outlook);
  if (!key) return null;
  const { icon: Icon, className, label } = GROWTH_CONFIG[key];
  return (
    <span title={label}>
      <Icon className={cn("h-3.5 w-3.5 shrink-0", className)} aria-label={label} />
    </span>
  );
}

// ─── Search fetch ─────────────────────────────────────────────

async function fetchCareerSearch(
  query: string,
  cluster: string,
): Promise<CareerSearchResponse> {
  const params = new URLSearchParams({ q: query, limit: "20", offset: "0" });
  if (cluster) params.set("cluster", cluster);
  const res = await fetch(`/api/career/search?${params.toString()}`);
  if (!res.ok) throw new Error("Career search failed");
  const body = (await res.json()) as { data?: CareerSearchResponse };
  if (!body.data) throw new Error("Career search failed");
  return body.data;
}

// ─── Sub-components ───────────────────────────────────────────

function EmptyState() {
  const suggestions = ["nurse", "software", "electrician"] as const;
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-muted">
        <BookOpen className="h-5 w-5 text-muted-foreground" />
      </div>
      <p className="text-sm font-medium text-foreground">Search for any career</p>
      <p className="mt-1 text-xs text-muted-foreground">
        Try{" "}
        {suggestions.map((s, i) => (
          <span key={s}>
            <span className="font-medium text-foreground/70">&ldquo;{s}&rdquo;</span>
            {i < suggestions.length - 1 ? ", " : ""}
          </span>
        ))}
      </p>
    </div>
  );
}

function NoResults({ query }: { query: string }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <p className="text-sm font-medium text-foreground">
        No results for &ldquo;{query}&rdquo;
      </p>
      <p className="mt-1 text-xs text-muted-foreground">
        Try a different keyword or clear the cluster filter.
      </p>
    </div>
  );
}

function CareerResultRow({
  career,
  isInComparison,
  comparisonDisabled,
  onSelect,
  onToggleComparison,
}: {
  career: CareerSerialized;
  isInComparison: boolean;
  comparisonDisabled: boolean;
  onSelect: () => void;
  onToggleComparison: (career: CareerSerialized) => void;
}) {
  const growth = parseGrowthOutlook(career.growthOutlook);
  const canAdd = isInComparison || !comparisonDisabled;

  return (
    <div className="group flex w-full items-center gap-2 px-4 py-2.5 transition-colors hover:bg-muted/60">
      {/* Main clickable area */}
      <button
        onClick={onSelect}
        className="flex min-w-0 flex-1 items-start gap-3 text-left focus-visible:outline-none"
        aria-label={`View details for ${career.title}`}
      >
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="truncate text-sm font-medium text-foreground">
              {career.title}
            </span>
            <Pill color="info">
              {career.cluster}
            </Pill>
          </div>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-xs font-semibold text-foreground/80">
              {formatSalary(career.medianSalary)}
              <span className="ml-0.5 font-normal text-muted-foreground">/yr</span>
            </span>

            {growth && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <GrowthIcon outlook={career.growthOutlook} />
                {career.growthPercent != null
                  ? `${career.growthPercent > 0 ? "+" : ""}${career.growthPercent}%`
                  : GROWTH_CONFIG[growth].label}
              </span>
            )}

            {career.educationTypical && (
              <span className="truncate text-xs text-muted-foreground">
                {career.educationTypical}
              </span>
            )}
          </div>
        </div>

        <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground/50 transition-transform group-hover:translate-x-0.5" />
      </button>

      {/* Add to comparison button
          Original h-6 w-6 is only 24px — too small for touch.
          We use a 44×44 tap area via padding, keeping the visual circle at 24px. */}
      <button
        onClick={(e) => {
          e.stopPropagation();
          onToggleComparison(career);
        }}
        disabled={!canAdd}
        title={
          isInComparison
            ? "Remove from comparison"
            : comparisonDisabled
            ? `Max ${MAX_COMPARISON} careers`
            : "Add to comparison"
        }
        className={cn(
          // Visual size stays h-6 w-6; min-h/min-w ensure the tap target hits 44px
          "flex h-6 w-6 min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full border transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
          isInComparison
            ? "border-primary bg-primary text-primary-foreground"
            : canAdd
            ? "border-border bg-background text-muted-foreground hover:border-primary hover:text-primary"
            : "cursor-not-allowed border-border/50 bg-muted/50 text-muted-foreground/30",
        )}
        aria-label={
          isInComparison ? `Remove ${career.title} from comparison` : `Add ${career.title} to comparison`
        }
      >
        {isInComparison ? (
          <Check className="h-3 w-3" />
        ) : (
          <Plus className="h-3 w-3" />
        )}
      </button>
    </div>
  );
}

// ─── Comparison bar (bottom of search view) ───────────────────

function ComparisonBar({
  count,
  onViewComparison,
  onClear,
}: {
  count: number;
  onViewComparison: () => void;
  onClear: () => void;
}) {
  if (count === 0) return null;

  return (
    <div className="flex items-center justify-between border-t bg-muted/40 px-4 py-2">
      <p className="text-xs text-muted-foreground">
        <span className="font-semibold text-foreground">{count}</span> career
        {count !== 1 ? "s" : ""} selected{" "}
        <button
          onClick={onClear}
          // Inline clear button needs a comfortable tap area too
          className="ml-1 min-h-[44px] px-1 text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
        >
          Clear
        </button>
      </p>
      {/* h-9 (36px) + py-2 wrapper gives a combined ~44px tap zone */}
      <Button
        color="primary"
        size="small"
        onClick={onViewComparison}
        interaction={count < 2 ? "disabled" : "enabled"}
        title={count < 2 ? "Select at least 2 careers to compare" : undefined}
        renderIcon={<BarChart2 aria-hidden size={14} />}
      >
        Compare {count >= 2 ? `(${count})` : ""}
      </Button>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────

export function CareerSearchPanel({ classId, lessonId }: CareerSearchPanelProps) {
  const [inputValue, setInputValue] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [selectedCluster, setSelectedCluster] = useState<string>("");

  const [selectedCareer, setSelectedCareer] = useState<CareerSerialized | null>(null);
  const [view, setView] = useState<"search" | "comparison">("search");

  const [comparedCareers, setComparedCareers] = useState<CareerSerialized[]>([]);

  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const enrichRequestedKeyRef = useRef<string | null>(null);
  const queryClient = useQueryClient();
  const { saveCareerSearch } = useLessonWorkspace();

  useEffect(() => {
    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, []);

  const handleClearInput = useCallback(() => {
    setInputValue("");
    setDebouncedQuery("");
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
  }, []);

  const handleToggleComparison = useCallback((career: CareerSerialized) => {
    setComparedCareers((prev) => {
      const exists = prev.some((c) => c.id === career.id);
      if (exists) return prev.filter((c) => c.id !== career.id);
      if (prev.length >= MAX_COMPARISON) return prev;
      return [...prev, career];
    });
  }, []);

  const handleRemoveFromComparison = useCallback((careerId: string) => {
    setComparedCareers((prev) => prev.filter((c) => c.id !== careerId));
  }, []);

  const isQueryActive = debouncedQuery.length > 0 || selectedCluster !== "";

  const { data, isFetching, isError, isSuccess } = useQuery<CareerSearchResponse>({
    queryKey: ["career-search", debouncedQuery, selectedCluster],
    queryFn: () => fetchCareerSearch(debouncedQuery, selectedCluster),
    enabled: isQueryActive,
    staleTime: 1000 * 60 * 2,
    placeholderData: (prev) => prev,
  });

  useEffect(() => {
    if (!isSuccess || isFetching || !data?.items?.length) return;

    const onetCodes = [
      ...new Set(
        data.items
          .map((c) => c.onetCode)
          .filter((c): c is string => Boolean(c && c.trim())),
      ),
    ];
    if (onetCodes.length === 0) return;

    const enrichKey = `${debouncedQuery}|${selectedCluster}|${data.items.map((i) => i.id).join(",")}`;
    if (enrichRequestedKeyRef.current === enrichKey) return;
    enrichRequestedKeyRef.current = enrichKey;

    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/career/enrich", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ onetCodes }),
        });
        if (cancelled || !res.ok) return;
        const body = (await res.json()) as {
          data?: { updated?: string[] };
        };
        const updated = body.data?.updated;
        if (updated && updated.length > 0) {
          await queryClient.invalidateQueries({
            queryKey: ["career-search", debouncedQuery, selectedCluster],
          });
        }
      } catch {
        // Non-fatal — DB snapshot is still shown
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    data,
    data?.items,
    debouncedQuery,
    isFetching,
    isSuccess,
    queryClient,
    selectedCluster,
  ]);

  useEffect(() => {
    if (!data?.items?.length || !selectedCareer) return;
    const fresh = data.items.find((c) => c.id === selectedCareer.id);
    if (fresh && fresh.updatedAt !== selectedCareer.updatedAt) {
      setSelectedCareer(fresh);
    }
  }, [data?.items, selectedCareer]);

  const handleSelectCareer = useCallback(
    async (career: CareerSerialized) => {
      setSelectedCareer(career);
      try {
        await saveCareerSearch?.({
          onetCode: career.onetCode ?? "",
          title: career.title,
          cluster: career.cluster,
          medianSalary: career.medianSalary,
          searchedAt: new Date().toISOString(),
          classId,
          lessonId,
        });
      } catch {
        // Non-fatal
      }
    },
    [saveCareerSearch, classId, lessonId],
  );

  const handleCloseDetail = useCallback(() => setSelectedCareer(null), []);

  const results = data?.items ?? [];
  const showEmpty = !isQueryActive;
  const showNoResults = isQueryActive && !isFetching && results.length === 0;
  const showResults = results.length > 0;

  const comparedIds = new Set(comparedCareers.map((c) => c.id));
  const comparisonFull = comparedCareers.length >= MAX_COMPARISON;

  // ─── Comparison view ──────────────────────────────────────
  if (view === "comparison") {
    return (
      <div className="flex h-full flex-col">
        <CareerComparison
          careers={comparedCareers}
          onRemove={handleRemoveFromComparison}
          onBack={() => setView("search")}
        />
      </div>
    );
  }

  // ─── Detail view ──────────────────────────────────────────
  if (selectedCareer) {
    return (
      <div className="flex h-full flex-col">
        <CareerDetailCard
          career={selectedCareer}
          onClose={handleCloseDetail}
          isInComparison={comparedIds.has(selectedCareer.id)}
          onToggleComparison={handleToggleComparison}
          comparisonDisabled={comparisonFull}
        />
        <ComparisonBar
          count={comparedCareers.length}
          onViewComparison={() => {
            setSelectedCareer(null);
            setView("comparison");
          }}
          onClear={() => setComparedCareers([])}
        />
      </div>
    );
  }

  // ─── Search view ──────────────────────────────────────────
  return (
    <div className="flex h-full flex-col">
      {/* Search controls */}
      <div className="space-y-2 p-4 pb-3">
        <TextInput
          renderLabel={<ScreenReaderContent>Career search</ScreenReaderContent>}
          value={inputValue}
          onChange={(_, value) => {
            setInputValue(value);
            if (debounceTimer.current) clearTimeout(debounceTimer.current);
            debounceTimer.current = setTimeout(() => {
              setDebouncedQuery(value.trim());
            }, 300);
          }}
          placeholder="Search careers…"
          renderBeforeInput={<Search aria-hidden className="h-3.5 w-3.5 text-muted-foreground" />}
          renderAfterInput={
            inputValue ? (
              <IconButton
                size="small"
                withBackground={false}
                withBorder={false}
                screenReaderLabel="Clear search"
                onClick={handleClearInput}
              >
                <X className="h-3 w-3" />
              </IconButton>
            ) : null
          }
        />

        <SimpleSelect
          renderLabel={<ScreenReaderContent>Filter by career cluster</ScreenReaderContent>}
          value={selectedCluster || "all"}
          onChange={(_, { value }) => {
            const v = String(value);
            setSelectedCluster(v === "all" ? "" : v);
          }}
        >
          <SimpleSelect.Option id="all" value="all">
            All clusters
          </SimpleSelect.Option>
          {CAREER_CLUSTERS.map((cluster) => (
            <SimpleSelect.Option key={cluster} id={cluster} value={cluster}>
              {cluster}
            </SimpleSelect.Option>
          ))}
        </SimpleSelect>
      </div>

      <Separator />

      {/* Results area */}
      <div className="relative flex-1 overflow-hidden">
        {isFetching && (
          <div className="absolute right-3 top-3 z-10">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
          </div>
        )}

        {showEmpty && <EmptyState />}
        {showNoResults && <NoResults query={debouncedQuery} />}

        {showResults && (
          <>
            <div className="px-4 py-2">
              <p className="text-xs text-muted-foreground">
                {data!.total} career{data!.total !== 1 ? "s" : ""}
                {debouncedQuery ? ` for "${debouncedQuery}"` : ""}
                {selectedCluster ? ` in ${selectedCluster}` : ""}
              </p>
            </div>
            <Separator />
            <ScrollArea className="h-[calc(100%-2.25rem)]">
              <div className="divide-y divide-border/50">
                {results.map((career) => (
                  <CareerResultRow
                    key={career.id}
                    career={career}
                    isInComparison={comparedIds.has(career.id)}
                    comparisonDisabled={comparisonFull}
                    onSelect={() => handleSelectCareer(career)}
                    onToggleComparison={handleToggleComparison}
                  />
                ))}
              </div>
            </ScrollArea>
          </>
        )}

        {isError && (
          <div className="flex items-center justify-center px-6 py-12 text-center">
            <p className="text-sm text-muted-foreground">
              Something went wrong. Please try again.
            </p>
          </div>
        )}
      </div>

      {/* Comparison bar */}
      <ComparisonBar
        count={comparedCareers.length}
        onViewComparison={() => setView("comparison")}
        onClear={() => setComparedCareers([])}
      />
    </div>
  );
}
