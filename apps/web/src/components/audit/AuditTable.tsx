"use client";

import * as React from "react";

import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

import {
  type AuditSeverity,
  SeverityBadge,
  getSeverityChipClasses,
} from "./SeverityBadge";

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * A single audit-log row. The shape is union-friendly between
 * `OrganizationAuditLog` (org-internal feed) and `AdminAuditLog` (Thorne
 * staff feed) — both expose the humanized columns added in Phase 1/5.
 *
 * `category` is org-only; `severity` is derived client-side from the action
 * meta map (the underlying tables don't store it). The API may pass it
 * through if known; otherwise it falls back to a sensible default.
 */
export interface AuditEntry {
  id: string;
  event: string;
  category?: string | null;
  severity?: AuditSeverity | string | null;
  actionLabel: string | null;
  summary: string | null;
  actorId?: string | null;
  actorName: string | null;
  actorEmail: string | null;
  targetUserId?: string | null;
  targetUserName: string | null;
  targetUserEmail: string | null;
  organizationId?: string | null;
  organizationName: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  metadata: Record<string, unknown> | null;
  correlationId: string | null;
  createdAt: string;
  // `AdminAuditLog`-specific fields used by the legacy /admin route.
  adminId?: string | null;
  action?: string | null;
  target?: string | null;
  details?: Record<string, unknown> | null;
  userId?: string | null;
  // Allow extra keys without losing type safety on the known ones.
  [key: string]: unknown;
}

interface AuditTableProps {
  entries: AuditEntry[];
  isLoading?: boolean;
  /**
   * Show the "Category" column (org feed only — `AdminAuditLog` has no
   * category). Defaults to `false`.
   */
  showCategory?: boolean;
  /**
   * Empty-state message override.
   */
  emptyMessage?: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function truncateIp(ip: string | null | undefined): string {
  if (!ip) return "—";
  // Truncate IPv6 — keep first 4 hextets.
  if (ip.includes(":")) {
    const parts = ip.split(":").filter(Boolean);
    if (parts.length > 4) {
      return `${parts.slice(0, 4).join(":")}…`;
    }
  }
  return ip;
}

function fallbackActor(entry: AuditEntry): string {
  return entry.actorName ?? entry.actorEmail ?? "Unknown actor";
}

function fallbackTarget(entry: AuditEntry): string | null {
  return entry.targetUserName ?? entry.targetUserEmail ?? null;
}

// ── Component ─────────────────────────────────────────────────────────────────

export function AuditTable({
  entries,
  isLoading,
  showCategory,
  emptyMessage = "No audit log entries found.",
}: AuditTableProps) {
  const [expandedRow, setExpandedRow] = React.useState<string | null>(null);

  const colCount = showCategory ? 6 : 5;

  return (
    <Card>
      <CardContent className="p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-4">When</TableHead>
              <TableHead>Who</TableHead>
              <TableHead>What</TableHead>
              {showCategory ? <TableHead>Category</TableHead> : null}
              <TableHead>On whom</TableHead>
              <TableHead>Where</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {entries.length === 0 && !isLoading ? (
              <TableRow>
                <TableCell
                  colSpan={colCount}
                  className="py-10 text-center text-muted-foreground pl-4"
                >
                  {emptyMessage}
                </TableCell>
              </TableRow>
            ) : null}

            {isLoading && entries.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={colCount}
                  className="py-10 text-center text-muted-foreground pl-4"
                >
                  Loading…
                </TableCell>
              </TableRow>
            ) : null}

            {entries.map((entry) => {
              const actorName = fallbackActor(entry);
              const targetName = fallbackTarget(entry);
              const isExpanded = expandedRow === entry.id;
              const severity = entry.severity ?? "info";

              return (
                <React.Fragment key={entry.id}>
                  <TableRow
                    className="cursor-pointer"
                    onClick={() =>
                      setExpandedRow((prev) => (prev === entry.id ? null : entry.id))
                    }
                  >
                    <TableCell className="pl-4 text-xs text-muted-foreground whitespace-nowrap">
                      {formatDateTime(entry.createdAt)}
                    </TableCell>
                    <TableCell className="text-sm">
                      <div className="flex flex-col">
                        <span
                          className="font-medium text-foreground"
                          title={entry.actorEmail ?? undefined}
                        >
                          {actorName}
                        </span>
                        {entry.actorEmail &&
                        entry.actorEmail !== actorName ? (
                          <span className="text-xs text-muted-foreground">
                            {entry.actorEmail}
                          </span>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">
                      <span
                        className={cn(
                          "inline-flex max-w-[260px] items-center rounded-full border px-2.5 py-0.5 text-xs font-medium",
                          getSeverityChipClasses(severity),
                        )}
                        title={entry.summary ?? entry.actionLabel ?? entry.event}
                      >
                        <span className="truncate">
                          {entry.actionLabel ?? entry.event}
                        </span>
                      </span>
                    </TableCell>
                    {showCategory ? (
                      <TableCell className="text-xs text-muted-foreground capitalize">
                        {entry.category ?? "—"}
                      </TableCell>
                    ) : null}
                    <TableCell className="text-sm">
                      {targetName ? (
                        <div className="flex flex-col">
                          <span
                            className="text-foreground"
                            title={entry.targetUserEmail ?? undefined}
                          >
                            {targetName}
                          </span>
                          {entry.targetUserEmail &&
                          entry.targetUserEmail !== targetName ? (
                            <span className="text-xs text-muted-foreground">
                              {entry.targetUserEmail}
                            </span>
                          ) : null}
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell
                      className="text-xs text-muted-foreground"
                      title={entry.ipAddress ?? undefined}
                    >
                      {truncateIp(entry.ipAddress)}
                    </TableCell>
                  </TableRow>

                  {isExpanded ? (
                    <TableRow>
                      <TableCell
                        colSpan={colCount}
                        className="bg-muted/30 pl-4 pr-4 pb-4 pt-3"
                      >
                        <ExpandedDetails entry={entry} />
                      </TableCell>
                    </TableRow>
                  ) : null}
                </React.Fragment>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}

// ── Expanded row ──────────────────────────────────────────────────────────────

function ExpandedDetails({ entry }: { entry: AuditEntry }) {
  const metadata =
    entry.metadata ?? entry.details ?? null;

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SeverityBadge severity={entry.severity ?? "info"} />
        {entry.category ? (
          <span className="rounded-full border border-border bg-background px-2 py-0.5 text-xs text-muted-foreground capitalize">
            {entry.category}
          </span>
        ) : null}
        <span className="font-mono text-[11px] text-muted-foreground">
          {entry.event}
        </span>
      </div>

      {entry.summary ? (
        <p className="text-sm text-foreground">{entry.summary}</p>
      ) : null}

      <div className="grid grid-cols-1 gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
        <DetailRow label="Actor ID" value={entry.actorId ?? entry.adminId ?? null} mono />
        <DetailRow label="Target user ID" value={entry.targetUserId ?? entry.userId ?? null} mono />
        <DetailRow label="Organization ID" value={entry.organizationId ?? null} mono />
        <DetailRow label="Organization" value={entry.organizationName ?? null} />
        <DetailRow label="Correlation ID" value={entry.correlationId ?? null} mono />
        <DetailRow label="User agent" value={entry.userAgent ?? null} />
      </div>

      <div>
        <p className="mb-1 text-xs font-medium text-muted-foreground">
          Metadata
        </p>
        <pre className="text-xs bg-background rounded border border-border p-3 overflow-x-auto whitespace-pre-wrap break-all">
          {metadata
            ? JSON.stringify(metadata, null, 2)
            : "No metadata available."}
        </pre>
      </div>
    </div>
  );
}

function DetailRow({
  label,
  value,
  mono,
}: {
  label: string;
  value: string | null | undefined;
  mono?: boolean;
}) {
  return (
    <div className="flex items-baseline gap-2">
      <span className="shrink-0 text-muted-foreground">{label}:</span>
      <span
        className={cn(
          "min-w-0 break-all",
          mono ? "font-mono text-[11px]" : "",
          value ? "text-foreground" : "text-muted-foreground",
        )}
      >
        {value ?? "—"}
      </span>
    </div>
  );
}
