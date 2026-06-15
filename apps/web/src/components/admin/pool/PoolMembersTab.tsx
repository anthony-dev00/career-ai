"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { DownloadIcon, PencilIcon } from "lucide-react";

import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { MemberSettingsDialog } from "./MemberSettingsDialog";

/**
 * Read-only workspace-admin view of pool member usage. Per-member status
 * (suspend / decommission / revoke-invite) is managed at the org-admin gate
 * (/api/organization/**). The pencil icon opens the rate-limit override
 * dialog, which is a billing/credit-pool concern that stays here.
 */

type FeatureBreakdown = Record<string, { runs: number; credits: number }>;

type MemberStatus = "active" | "suspended" | "decommissioned" | "invited";

type MemberUsage = {
  memberId: string;
  userId: string | null;
  name: string | null;
  email: string | null;
  userStatus: string | null;
  creditsUsed: number;
  sessionsToday: number;
  suspended: boolean;
  dailySessionLimitsOverride: Record<string, number> | null;
  maxConcurrentSessionsOverride: number | null;
  featureBreakdown: FeatureBreakdown;
  lastActiveAt: string | null;
};

type MembersUsageResponse = {
  period: { from: string; to: string | null };
  members: MemberUsage[];
  totals: {
    totalCreditsUsed: number;
    totalRuns: number;
    activeMembers: number;
    inactiveMembers: number;
  };
};

const FEATURE_KEYS = ["cv", "speech", "sim", "interview"] as const;
const FEATURE_LABELS: Record<string, string> = {
  cv: "CV",
  speech: "Speech",
  sim: "Sim",
  interview: "Interview",
};

const STATUS_LABEL: Record<MemberStatus, string> = {
  active: "Active",
  suspended: "Suspended",
  decommissioned: "Decommissioned",
  invited: "Invited",
};

function getFeatureRuns(breakdown: FeatureBreakdown, key: string): number {
  let total = 0;
  for (const [feature, data] of Object.entries(breakdown)) {
    if (feature.startsWith(key)) {
      total += data.runs;
    }
  }
  return total;
}

function escapeCSV(value: string | number): string {
  let str = String(value).replace(/\r?\n/g, " ");
  if (str.includes(",") || str.includes('"') || str.includes("\r") || str.includes("\n")) {
    str = `"${str.replace(/"/g, '""')}"`;
  }
  if (/^[=+\-@]/.test(str)) {
    str = `'${str}`;
  }
  return str;
}

function exportCsv(members: MemberUsage[]) {
  const header = ["Name", "Email", "Consumed", "Sessions Today", "Status", "CV", "Speech", "Sim", "Interview"];
  const rows = members.map((m) => [
    m.name ?? "",
    m.email ?? "",
    m.creditsUsed,
    m.sessionsToday,
    m.suspended ? "Suspended" : "Active",
    getFeatureRuns(m.featureBreakdown, "cv"),
    getFeatureRuns(m.featureBreakdown, "speech"),
    getFeatureRuns(m.featureBreakdown, "sim"),
    getFeatureRuns(m.featureBreakdown, "interview"),
  ]);

  const csv = [header, ...rows]
    .map((row) => row.map(escapeCSV).join(","))
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "member-usage.csv";
  a.click();
  URL.revokeObjectURL(url);
}

interface PoolMembersTabProps {
  orgId: string;
  organizationName?: string;
}

export function PoolMembersTab({ orgId }: PoolMembersTabProps) {
  const [editingMember, setEditingMember] = useState<MemberUsage | null>(null);
  const [capDialogOpen, setCapDialogOpen] = useState(false);

  const query = useQuery<MembersUsageResponse>({
    queryKey: adminQueryKeys.organizations.membersUsage(orgId),
    queryFn: async () => {
      const res = await fetch(`/api/admin/organizations/${orgId}/members/usage`);
      if (!res.ok) throw new Error("Failed to load member usage.");
      return res.json() as Promise<MembersUsageResponse>;
    },
    staleTime: 30_000,
  });

  const rows = useMemo(
    () =>
      (query.data?.members ?? []).map((m) => ({
        memberId: m.memberId,
        userId: m.userId,
        name: m.name ?? m.email ?? "Unknown",
        email: m.email ?? "-",
        // Decommission is a global user-level status; check it before org-level suspension
        resolvedStatus: (
          m.userStatus === "DECOMMISSIONED" ? "decommissioned"
          : m.suspended ? "suspended"
          : "active"
        ) as MemberStatus,
        data: m,
      })),
    [query.data?.members],
  );

  function openCapDialog(member: MemberUsage) {
    setEditingMember(member);
    setCapDialogOpen(true);
  }

  if (query.isPending) {
    return (
      <div className="space-y-3 pt-4">
        <Skeleton className="h-5 w-48" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (query.isError) {
    return (
      <p className="pt-4 text-sm text-muted-foreground">Unable to load member usage.</p>
    );
  }

  const { totals } = query.data;

  return (
    <>
      <div className="space-y-4 pt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{totals.activeMembers} active</span>
            {" / "}
            <span>{totals.inactiveMembers} inactive</span>
            {" members"}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => exportCsv(rows.map((r) => r.data))}
            disabled={rows.length === 0}
          >
            <DownloadIcon className="mr-1.5 size-4" />
            Export CSV
          </Button>
        </div>

        <div className="overflow-x-auto rounded-xl border border-border bg-white shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="text-right">Today</TableHead>
                <TableHead className="text-right">Consumed</TableHead>
                <TableHead>Status</TableHead>
                {FEATURE_KEYS.map((key) => (
                  <TableHead key={key} className="text-right">
                    {FEATURE_LABELS[key]}
                  </TableHead>
                ))}
                <TableHead className="text-right">Rate limits</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.memberId}>
                  <TableCell>
                    <div>
                      <p className="font-medium text-foreground">{row.name}</p>
                      {row.data.name && row.data.email ? (
                        <p className="text-xs text-muted-foreground">{row.email}</p>
                      ) : null}
                    </div>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.data.sessionsToday}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {row.data.creditsUsed.toLocaleString()}
                  </TableCell>
                  <TableCell>{STATUS_LABEL[row.resolvedStatus]}</TableCell>
                  {FEATURE_KEYS.map((key) => (
                    <TableCell key={key} className="text-right tabular-nums text-muted-foreground">
                      {getFeatureRuns(row.data.featureBreakdown, key) || "—"}
                    </TableCell>
                  ))}
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openCapDialog(row.data)}
                      title="Edit rate limit settings"
                    >
                      <PencilIcon className="size-4" />
                      <span className="sr-only">Edit rate limits for {row.name}</span>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {rows.length === 0 ? (
            <Empty>No active members found.</Empty>
          ) : null}
        </div>
      </div>

      <MemberSettingsDialog
        orgId={orgId}
        member={
          editingMember
            ? {
                memberId: editingMember.memberId,
                name: editingMember.name,
                email: editingMember.email,
                suspended: editingMember.suspended,
                dailySessionLimitsOverride: editingMember.dailySessionLimitsOverride,
                maxConcurrentSessionsOverride: editingMember.maxConcurrentSessionsOverride,
              }
            : null
        }
        open={capDialogOpen}
        onOpenChange={(open) => {
          setCapDialogOpen(open);
          if (!open) setEditingMember(null);
        }}
      />
    </>
  );
}
