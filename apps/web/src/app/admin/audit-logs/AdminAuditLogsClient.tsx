"use client";

import * as React from "react";

import { AuditTable, type AuditEntry } from "@/components/audit/AuditTable";
import {
  AuditFilters,
  EMPTY_AUDIT_FILTERS,
  type AuditFilterValues,
} from "@/components/audit/AuditFilters";
import { Button } from "@/components/ui/button";

const PAGE_SIZE = 25;

interface AdminAuditApiResponse {
  data: AuditEntry[];
  meta: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
}

export function AdminAuditLogsClient() {
  const [filters, setFilters] = React.useState<AuditFilterValues>(EMPTY_AUDIT_FILTERS);
  const [entries, setEntries] = React.useState<AuditEntry[]>([]);
  const [page, setPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
  const [total, setTotal] = React.useState(0);
  const [loading, setLoading] = React.useState(false);
  const fetchIdRef = React.useRef(0);

  const fetchEntries = React.useCallback(
    async (nextPage: number, currentFilters: AuditFilterValues) => {
      const id = ++fetchIdRef.current;
      setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set("page", String(nextPage));
        params.set("pageSize", String(PAGE_SIZE));
        if (currentFilters.from) {
          params.set("startDate", new Date(currentFilters.from).toISOString());
        }
        if (currentFilters.to) {
          const end = new Date(currentFilters.to);
          end.setHours(23, 59, 59, 999);
          params.set("endDate", end.toISOString());
        }

        const res = await fetch(`/api/admin/audit-logs?${params.toString()}`);
        if (id !== fetchIdRef.current) return;
        if (!res.ok) {
          setEntries([]);
          setTotalPages(1);
          setTotal(0);
          return;
        }
        const json = (await res.json()) as AdminAuditApiResponse;
        const search = currentFilters.search.trim().toLowerCase();
        const filtered = search
          ? json.data.filter((e) =>
              [e.actorEmail, e.targetUserEmail]
                .filter(Boolean)
                .some((v) => v!.toLowerCase().includes(search)),
            )
          : json.data;
        setEntries(filtered);
        setTotalPages(json.meta.totalPages);
        setTotal(json.meta.total);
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
    void fetchEntries(page, filters);
  }, [fetchEntries, page, filters]);

  return (
    <div className="space-y-4">
      <AuditFilters
        values={filters}
        onChange={(next) => {
          setFilters(next);
          setPage(1);
        }}
        // AdminAuditLog has no per-row category — the filter would never
        // narrow results, so the category select is hidden here.
        hideCategory
      />

      <AuditTable entries={entries} isLoading={loading} />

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
