"use client";

import * as React from "react";

import { AuditTable, type AuditEntry } from "@/components/audit/AuditTable";
import {
  AuditFilters,
  EMPTY_AUDIT_FILTERS,
  type AuditFilterValues,
} from "@/components/audit/AuditFilters";
import { Button } from "@/components/ui/button";

const PAGE_LIMIT = 50;

interface OrgAuditApiResponse {
  entries: AuditEntry[];
  pagination: {
    page: number;
    limit: number;
    total: number;
  };
}

interface OrgAuditViewClientProps {
  organizationId: string;
}

export function OrgAuditViewClient({ organizationId }: OrgAuditViewClientProps) {
  const [filters, setFilters] = React.useState<AuditFilterValues>(EMPTY_AUDIT_FILTERS);
  const [entries, setEntries] = React.useState<AuditEntry[]>([]);
  const [page, setPage] = React.useState(1);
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
        params.set("limit", String(PAGE_LIMIT));

        const res = await fetch(
          `/api/admin/organizations/${organizationId}/audit?${params.toString()}`,
        );
        if (id !== fetchIdRef.current) return;
        if (!res.ok) {
          setEntries([]);
          setTotal(0);
          return;
        }
        const json = (await res.json()) as OrgAuditApiResponse;
        // Apply category/severity/email filters client-side — the support
        // endpoint is intentionally narrow (no filters on the server) and
        // every read is audited, so we keep it that way.
        let filtered = json.entries;
        if (currentFilters.category) {
          filtered = filtered.filter(
            (e) => (e.category ?? "") === currentFilters.category,
          );
        }
        if (currentFilters.severity) {
          filtered = filtered.filter(
            (e) => (e.severity ?? "") === currentFilters.severity,
          );
        }
        if (currentFilters.search) {
          const search = currentFilters.search.toLowerCase();
          filtered = filtered.filter((e) =>
            [e.actorEmail, e.targetUserEmail]
              .filter(Boolean)
              .some((v) => v!.toLowerCase().includes(search)),
          );
        }
        if (currentFilters.from) {
          const from = new Date(currentFilters.from).getTime();
          filtered = filtered.filter(
            (e) => new Date(e.createdAt).getTime() >= from,
          );
        }
        if (currentFilters.to) {
          const end = new Date(currentFilters.to);
          end.setHours(23, 59, 59, 999);
          const to = end.getTime();
          filtered = filtered.filter(
            (e) => new Date(e.createdAt).getTime() <= to,
          );
        }
        setEntries(filtered);
        setTotal(json.pagination.total);
      } catch {
        if (id !== fetchIdRef.current) return;
        setEntries([]);
        setTotal(0);
      } finally {
        if (id === fetchIdRef.current) setLoading(false);
      }
    },
    [organizationId],
  );

  React.useEffect(() => {
    void fetchEntries(page, filters);
  }, [fetchEntries, page, filters]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));

  return (
    <div className="space-y-4">
      <AuditFilters
        values={filters}
        onChange={(next) => {
          setFilters(next);
          setPage(1);
        }}
      />

      <AuditTable entries={entries} isLoading={loading} showCategory />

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
