"use client";

import Link from "next/link";
import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { Users } from "lucide-react";

import { adminApi } from "@/lib/admin/api/client";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import type { AdminMembersResponse } from "@/lib/admin/api/schemas";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

/**
 * Read-only workspace-admin view of organization members.
 *
 * Mutations (invite / suspend / decommission / revoke) live at the
 * org-admin gate (requireOrgAdmin) — see /api/organization/**. Workspace
 * admins only audit member state across orgs from here.
 */

type Member = {
  id: string;
  invitedEmail: string | null;
  status: string;
  suspended?: boolean;
  user: {
    id: string;
    name: string | null;
    email: string | null;
    status: string | null;
  } | null;
};

interface MembersTableProps {
  members: Member[];
  organizationId: string;
}

function membersToResponse(members: Member[]): AdminMembersResponse {
  return {
    members: members.map((member) => ({
      id: member.id,
      status: member.status,
      invitedEmail: member.invitedEmail,
      joinedAt: null,
      suspended: member.suspended ?? false,
      user: member.user
        ? {
            id: member.user.id,
            name: member.user.name,
            email: member.user.email,
            status: member.user.status,
          }
        : null,
    })),
    meta: {
      page: 1,
      pageSize: 100,
      total: members.length,
      totalPages: 1,
    },
    filters: {
      search: undefined,
      status: undefined,
    },
  };
}

function statusLabel(member: {
  status: string;
  suspended?: boolean;
  invitedEmail: string | null;
  user: { status: string | null } | null;
}): string {
  if (!member.user && member.invitedEmail) return "invited";
  if (member.user?.status === "DECOMMISSIONED") return "decommissioned";
  if (member.suspended) return "suspended";
  return "active";
}

export function MembersTable({ members, organizationId }: MembersTableProps) {
  const params = useMemo(() => {
    const next = new URLSearchParams();
    next.set("page", "1");
    next.set("pageSize", "100");
    return next;
  }, []);

  const membersQuery = useQuery({
    queryKey: adminQueryKeys.organizations.members(organizationId, {
      page: 1,
      pageSize: 100,
    }),
    queryFn: () => adminApi.members(organizationId, params),
    initialData: membersToResponse(members),
    staleTime: 60_000,
  });

  const rows = useMemo(
    () =>
      membersQuery.data.members.map((member) => ({
        id: member.id,
        userId: member.user?.id ?? null,
        name: member.user?.name || member.invitedEmail || "Pending",
        email: member.user?.email || member.invitedEmail || "-",
        statusLabel: statusLabel(member),
      })),
    [membersQuery.data.members],
  );

  return (
    <div className="w-full space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Users className="size-4" />
          <span>
            {rows.length} member{rows.length !== 1 ? "s" : ""}
          </span>
        </div>
        <Button asChild variant="ghost" size="sm">
          <Link href={`/admin/organizations/${organizationId}`}>
            View organization
          </Link>
        </Button>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-background">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium">{row.name}</TableCell>
                <TableCell className="text-muted-foreground">
                  {row.email}
                </TableCell>
                <TableCell className="capitalize">{row.statusLabel}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        {rows.length === 0 ? <Empty>No members yet.</Empty> : null}
      </div>
    </div>
  );
}
