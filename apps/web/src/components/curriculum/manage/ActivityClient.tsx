"use client";

import * as React from "react";
import {
  UserPlus, UserMinus, Ban, ShieldCheck, ArrowLeftRight,
  GraduationCap, UserCheck, UserX, BookOpen, Building2,
  ChevronLeft, ChevronRight, Filter, X,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { manageTrail } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CurriculumAuditAction } from "@/lib/curriculum/audit-actions";

// ─── Types ──────────────────────────────────────────────────────────────────

interface AuditEntry {
  id: string;
  action: string;
  actorName: string;
  target: string;
  details: Record<string, unknown> | null;
  createdAt: string;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

// ─── Action Display Map ─────────────────────────────────────────────────────

const ACTION_META: Record<string, { icon: LucideIcon; label: string; descriptionFn: (entry: AuditEntry) => string }> = {
  [CurriculumAuditAction.MEMBER_INVITED]: {
    icon: UserPlus,
    label: "Member Invited",
    descriptionFn: (e) => `${e.actorName} invited ${(e.details?.email as string) ?? e.target} as ${(e.details?.role as string) ?? "member"}`,
  },
  [CurriculumAuditAction.MEMBER_REMOVED]: {
    icon: UserMinus,
    label: "Member Removed",
    descriptionFn: (e) => `${e.actorName} removed ${(e.details?.email as string) ?? e.target}`,
  },
  [CurriculumAuditAction.MEMBER_SUSPENDED]: {
    icon: Ban,
    label: "Member Suspended",
    descriptionFn: (e) => `${e.actorName} suspended ${(e.details?.email as string) ?? e.target}`,
  },
  [CurriculumAuditAction.MEMBER_UNSUSPENDED]: {
    icon: ShieldCheck,
    label: "Member Unsuspended",
    descriptionFn: (e) => `${e.actorName} unsuspended ${(e.details?.email as string) ?? e.target}`,
  },
  [CurriculumAuditAction.ROLE_CHANGED]: {
    icon: ArrowLeftRight,
    label: "Role Changed",
    descriptionFn: (e) => `${e.actorName} changed ${(e.details?.email as string) ?? e.target}'s role from ${(e.details?.previousRole as string) ?? "?"} to ${(e.details?.newRole as string) ?? "?"}`,
  },
  [CurriculumAuditAction.CLASS_CREATED]: {
    icon: GraduationCap,
    label: "Class Created",
    descriptionFn: (e) => `${e.actorName} created class ${(e.details?.className as string) ?? e.target}`,
  },
  [CurriculumAuditAction.STUDENT_ENROLLED]: {
    icon: UserCheck,
    label: "Student Enrolled",
    descriptionFn: (e) => `${e.actorName} enrolled ${(e.details?.email as string) ?? e.target} in a class`,
  },
  [CurriculumAuditAction.STUDENT_REMOVED]: {
    icon: UserX,
    label: "Student Removed",
    descriptionFn: (e) => `${e.actorName} removed ${(e.details?.email as string) ?? e.target} from a class`,
  },
  [CurriculumAuditAction.CURRICULUM_ASSIGNED]: {
    icon: BookOpen,
    label: "Curriculum Assigned",
    descriptionFn: (e) => `${e.actorName} assigned curriculum to ${(e.details?.className as string) ?? e.target}`,
  },
  [CurriculumAuditAction.ORG_NAME_UPDATED]: {
    icon: Building2,
    label: "Org Name Updated",
    descriptionFn: (e) => `${e.actorName} renamed organization from "${(e.details?.previousName as string) ?? "?"}" to "${(e.details?.newName as string) ?? "?"}"`,
  },
};

function getActionMeta(action: string) {
  return ACTION_META[action] ?? {
    icon: Filter,
    label: action,
    descriptionFn: (e: AuditEntry) => `${e.actorName} performed ${action} on ${e.target}`,
  };
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

// ─── Component ──────────────────────────────────────────────────────────────

export function ActivityClient() {
  const [entries, setEntries] = React.useState<AuditEntry[]>([]);
  const [pagination, setPagination] = React.useState<Pagination>({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [loading, setLoading] = React.useState(true);

  // Filters
  const [actionFilter, setActionFilter] = React.useState<string>("");
  const [fromDate, setFromDate] = React.useState("");
  const [toDate, setToDate] = React.useState("");

  const fetchIdRef = React.useRef(0);

  const fetchAuditLog = React.useCallback(async (page: number) => {
    const id = ++fetchIdRef.current;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(page));
      params.set("limit", "20");
      if (actionFilter) params.set("action", actionFilter);
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);

      const res = await fetch(`/api/curriculum/manage/audit?${params}`);
      if (id !== fetchIdRef.current) return; // stale response — discard
      const body = await res.json();
      if (res.ok) {
        setEntries(body.data.entries);
        setPagination(body.data.pagination);
      }
    } catch {
      if (id !== fetchIdRef.current) return;
      setEntries([]);
      setPagination({ page: 1, limit: 20, total: 0, totalPages: 0 });
    } finally {
      if (id === fetchIdRef.current) setLoading(false);
    }
  }, [actionFilter, fromDate, toDate]);

  React.useEffect(() => {
    void fetchAuditLog(1);
  }, [fetchAuditLog]);

  function clearFilters() {
    setActionFilter("");
    setFromDate("");
    setToDate("");
  }

  const hasFilters = actionFilter || fromDate || toDate;

  const actionOptions = Object.entries(CurriculumAuditAction).map(([, value]) => ({
    value,
    label: ACTION_META[value]?.label ?? value,
  }));

  return (
    <div className="space-y-6">
      <StaffPageHeader
        breadcrumbs={manageTrail("Activity")}
        title="Activity"
        description="Audit log of curriculum management actions for your organization."
        secondaryActions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              window.location.href = "/api/curriculum/manage/audit/export";
            }}
          >
            Export CSV
          </Button>
        }
      />

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <Select value={actionFilter} onValueChange={(v) => setActionFilter(v === "all" ? "" : v)}>
          <SelectTrigger className="w-[200px]" aria-label="Filter by action">
            <SelectValue placeholder="All actions" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All actions</SelectItem>
            {actionOptions.map((opt) => (
              <SelectItem key={opt.value} value={opt.value}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Input
          type="date"
          value={fromDate}
          onChange={(e) => setFromDate(e.target.value)}
          className="w-[160px]"
          aria-label="From date"
        />
        <Input
          type="date"
          value={toDate}
          onChange={(e) => setToDate(e.target.value)}
          className="w-[160px]"
          aria-label="To date"
        />

        {hasFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters} className="gap-1">
            <X className="h-3 w-3" />
            Clear
          </Button>
        )}
      </div>

      {/* Feed */}
      <div className="rounded-xl border border-border bg-white shadow-sm divide-y divide-border">
        {loading ? (
          <div className="p-8 text-center text-muted-foreground text-sm">Loading...</div>
        ) : entries.length === 0 ? (
          <div className="p-8 text-center text-muted-foreground text-sm">No activity found.</div>
        ) : (
          entries.map((entry) => {
            const meta = getActionMeta(entry.action);
            const Icon = meta.icon;
            return (
              <div key={entry.id} className="flex items-start gap-3 px-4 py-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-muted">
                  <Icon className="h-4 w-4 text-muted-foreground" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm">{meta.descriptionFn(entry)}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{relativeTime(entry.createdAt)}</p>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pagination */}
      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Page {pagination.page} of {pagination.totalPages} ({pagination.total} entries)
          </p>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page <= 1 || loading}
              onClick={() => void fetchAuditLog(pagination.page - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => void fetchAuditLog(pagination.page + 1)}
            >
              Next
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
