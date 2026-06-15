"use client";

import * as React from "react";

import { AuditTable, type AuditEntry } from "@/components/audit/AuditTable";
import {
  AuditFilters,
  EMPTY_AUDIT_FILTERS,
  type AuditFilterValues,
} from "@/components/audit/AuditFilters";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const PAGE_LIMIT = 25;

interface AuditApiResponse {
  entries: AuditEntry[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

interface CategoryTab {
  value: string;
  label: string;
}

const TABS: CategoryTab[] = [
  { value: "", label: "All" },
  { value: "auth", label: "Auth" },
  { value: "member", label: "Members" },
  { value: "sso", label: "SSO" },
  { value: "class", label: "Classes" },
  { value: "curriculum", label: "Curriculum" },
];

export function AuditPageClient() {
  const [activeTab, setActiveTab] = React.useState<string>("");
  const [filters, setFilters] = React.useState<AuditFilterValues>(EMPTY_AUDIT_FILTERS);
  const [entries, setEntries] = React.useState<AuditEntry[]>([]);
  const [page, setPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const [total, setTotal] = React.useState(0);
  const [loading, setLoading] = React.useState(false);
  const fetchIdRef = React.useRef(0);

  // The active tab clamps the category filter — when a non-empty tab is
  // active, the category select in the filters bar is hidden.
  const effectiveCategory = activeTab || filters.category;

  const fetchEntries = React.useCallback(
    async (
      nextPage: number,
      currentFilters: AuditFilterValues,
      tabCategory: string,
    ) => {
      const id = ++fetchIdRef.current;
      setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set("page", String(nextPage));
        params.set("limit", String(PAGE_LIMIT));
        const cat = tabCategory || currentFilters.category;
        if (cat) params.set("category", cat);
        if (currentFilters.severity) params.set("severity", currentFilters.severity);
        if (currentFilters.from) {
          params.set("from", new Date(currentFilters.from).toISOString());
        }
        if (currentFilters.to) {
          // End-of-day to make `to` inclusive of the picked date.
          const end = new Date(currentFilters.to);
          end.setHours(23, 59, 59, 999);
          params.set("to", end.toISOString());
        }

        const res = await fetch(`/api/organization/audit?${params.toString()}`);
        if (id !== fetchIdRef.current) return;
        if (!res.ok) {
          setEntries([]);
          setTotalPages(1);
          setTotal(0);
          return;
        }
        const json = (await res.json()) as AuditApiResponse;
        const search = currentFilters.search.trim().toLowerCase();
        const filtered = search
          ? json.entries.filter((e) =>
              [e.actorEmail, e.targetUserEmail]
                .filter(Boolean)
                .some((v) => v!.toLowerCase().includes(search)),
            )
          : json.entries;
        setEntries(filtered);
        setTotalPages(json.pagination.totalPages);
        setTotal(json.pagination.total);
      } catch {
        if (id !== fetchIdRef.current) return;
        setEntries([]);
        setTotalPages(1);
        setTotal(0);
      } finally {
        if (id === fetchIdRef.current) setLoading(false);
      }
    },
    [],
  );

  React.useEffect(() => {
    void fetchEntries(page, filters, activeTab);
  }, [fetchEntries, page, filters, activeTab]);

  return (
    <div className="space-y-4">
      {/* Tabs */}
      <nav className="flex flex-wrap gap-1 border-b border-border">
        {TABS.map((tab) => {
          const isActive = activeTab === tab.value;
          return (
            <button
              key={tab.value || "all"}
              type="button"
              onClick={() => {
                setActiveTab(tab.value);
                setPage(1);
              }}
              className={cn(
                "px-4 py-2 -mb-px text-sm font-medium border-b-2 transition-colors",
                isActive
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground hover:border-border",
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Filters */}
      <AuditFilters
        values={filters}
        onChange={(next) => {
          setFilters(next);
          setPage(1);
        }}
        hideCategory={Boolean(activeTab)}
      />

      {/* Table */}
      <AuditTable
        entries={entries}
        isLoading={loading}
        showCategory={!effectiveCategory}
      />

      {/* Pagination */}
      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          {total > 0
            ? `Page ${page} of ${totalPages} · ${total} entries`
            : "No entries"}
        </p>
        {totalPages > 1 && (
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
