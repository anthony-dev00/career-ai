"use client";

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty } from "@/components/ui/empty";
import { adminApi } from "@/lib/admin/api/client";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import type { AdminInvitesResponse } from "@/lib/admin/api/schemas";

/**
 * Read-only workspace-admin view of an organization's outstanding invites.
 *
 * Invites are created and revoked through the org-admin gate
 * (/api/organization/invites), not from here. This panel exists so support
 * staff can audit pending invites without exposing the mutation surface.
 */

function buildInviteParams(organizationId: string) {
  const params = new URLSearchParams();
  params.set("organizationId", organizationId);
  params.set("status", "pending");
  params.set("page", "1");
  params.set("pageSize", "20");
  return params;
}

export function OrganizationInvitesPanel({
  organizationId,
  initialData,
  embedded = false,
}: {
  organizationId: string;
  organizationName?: string;
  initialData: AdminInvitesResponse;
  embedded?: boolean;
}) {
  const params = useMemo(() => buildInviteParams(organizationId), [organizationId]);

  const invitesQuery = useQuery({
    queryKey: adminQueryKeys.invites.list({
      organizationId,
      status: "pending",
      page: 1,
      pageSize: 20,
    }),
    queryFn: () => adminApi.invites(params),
    initialData,
    staleTime: 60_000,
  });

  const invites = invitesQuery.data.invites;

  const list = (
    <div className="space-y-2">
      {invites.length === 0 ? (
        <Empty>No pending invites.</Empty>
      ) : (
        invites.map((invite) => (
          <div
            key={invite.id}
            className="flex items-center justify-between rounded border p-3"
          >
            <div>
              <p className="font-medium">{invite.email}</p>
              <p className="text-xs text-muted-foreground">
                Expires {invite.expiresAt.slice(0, 10)}
              </p>
            </div>
            <span className="text-xs text-muted-foreground capitalize">
              {invite.status}
            </span>
          </div>
        ))
      )}
    </div>
  );

  if (embedded) {
    return list;
  }

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>Outstanding invites</CardTitle>
      </CardHeader>
      <CardContent>{list}</CardContent>
    </Card>
  );
}
