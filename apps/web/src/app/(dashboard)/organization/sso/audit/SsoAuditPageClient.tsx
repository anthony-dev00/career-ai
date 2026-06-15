"use client";

import * as React from "react";
import Link from "next/link";

import { AuditTable, type AuditEntry } from "@/components/audit/AuditTable";
import {
  AuditFilters,
  EMPTY_AUDIT_FILTERS,
  type AuditFilterValues,
} from "@/components/audit/AuditFilters";
import { Button } from "@/components/ui/button";

interface SsoAuditPageClientProps {
  breakGlassActiveUntil: string | null;
}

interface AuditApiResponse {
  entries: AuditEntry[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

const PAGE_LIMIT = 25;

export function SsoAuditPageClient({
  breakGlassActiveUntil,
}: SsoAuditPageClientProps) {
  const [filters, setFilters] = React.useState<AuditFilterValues>(EMPTY_AUDIT_FILTERS);
  const [entries, setEntries] = React.useState<AuditEntry[]>([]);
  const [page, setPage] = React.useState(1);
  const [totalPages, setTotalPages] = React.useState(1);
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
        params.set("category", "sso");
        if (currentFilters.severity) params.set("severity", currentFilters.severity);
        if (currentFilters.from) {
          params.set("from", new Date(currentFilters.from).toISOString());
        }
        if (currentFilters.to) {
          params.set("to", new Date(currentFilters.to).toISOString());
        }

        const res = await fetch(`/api/organization/audit?${params.toString()}`);
        if (id !== fetchIdRef.current) return;
        if (!res.ok) {
          setEntries([]);
          setTotalPages(1);
          return;
        }
        const json = (await res.json()) as AuditApiResponse;
        // Client-side email search across actor + target.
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
      } catch {
        if (id !== fetchIdRef.current) return;
        setEntries([]);
        setTotalPages(1);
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-xl font-semibold">SSO Audit Log</h2>
          <p className="text-sm text-muted-foreground">
            SSO-related events for your organization. For the full feed, see{" "}
            <Link
              href="/organization/audit"
              className="text-primary underline hover:no-underline"
            >
              all audit logs
            </Link>
            .
          </p>
        </div>
      </div>

      {breakGlassActiveUntil && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span className="font-semibold">Break-glass access is active.</span>{" "}
          Password fallback is enabled and expires at{" "}
          <span className="font-medium">
            {new Date(breakGlassActiveUntil).toLocaleString()}
          </span>
          .
        </div>
      )}

      <AuditFilters
        values={filters}
        onChange={(next) => {
          setFilters(next);
          setPage(1);
        }}
        hideCategory
      />

      <AuditTable entries={entries} isLoading={loading} />

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Page {page} of {totalPages}
          </p>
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
        </div>
      )}
    </div>
  );
}
