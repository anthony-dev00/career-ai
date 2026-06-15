"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";

import { adminApi } from "@/lib/admin/api/client";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/empty";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

import { ROLE_BADGE_COLORS, ROLE_LABELS, STATUS_BADGE_COLORS } from "./constants";
import type { AdminListClientProps } from "./types";
import { AdminDeactivateButton } from "./AdminDeactivateButton";
import { AdminInviteDialog } from "./AdminInviteDialog";
import { AdminOrgAssignmentEditor } from "./AdminOrgAssignmentEditor";
import { AdminRoleEditor } from "./AdminRoleEditor";
import { AuditLogViewer } from "./AuditLogViewer";

export function AdminListClient({ currentAdminId, canEdit }: AdminListClientProps) {
  const [inviteOpen, setInviteOpen] = useState(false);

  const query = useQuery({
    queryKey: adminQueryKeys.admins.list(),
    queryFn: () => adminApi.adminsList(),
    staleTime: 60_000,
  });

  const admins = query.data?.data ?? [];

  return (
    <>
      <Tabs defaultValue="admins">
        <TabsList>
          <TabsTrigger value="admins">Admins</TabsTrigger>
          <TabsTrigger value="audit-log">Audit Log</TabsTrigger>
        </TabsList>

        <TabsContent value="admins">
          <div className="space-y-4 pt-4">
            {canEdit && (
              <div className="flex justify-end">
                <Button sound="swoosh" onClick={() => setInviteOpen(true)}>Invite Admin</Button>
              </div>
            )}

            {query.isPending ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-12 w-full" />
                ))}
              </div>
            ) : query.isError ? (
              <p className="py-6 text-center text-sm text-destructive">
                Failed to load admin accounts. Please refresh and try again.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border bg-background">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead className="hidden sm:table-cell">Email</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead className="hidden sm:table-cell">Status</TableHead>
                      <TableHead className="hidden md:table-cell">Orgs</TableHead>
                      {canEdit && <TableHead />}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {admins.map((admin) => {
                      const isSelf = admin.id === currentAdminId;
                      return (
                        <TableRow key={admin.id}>
                          <TableCell>
                            <p className="font-medium">
                              {admin.name}
                              {isSelf && (
                                <span className="ml-1.5 text-xs text-muted-foreground">(you)</span>
                              )}
                            </p>
                            <p className="mt-0.5 text-xs text-muted-foreground sm:hidden">
                              {admin.email}
                            </p>
                            <span
                              className={`mt-1 inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium sm:hidden ${STATUS_BADGE_COLORS[admin.status]}`}
                            >
                              {admin.status === "ACTIVE" ? "Active" : "Deactivated"}
                            </span>
                          </TableCell>
                          <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">
                            {admin.email}
                          </TableCell>
                          <TableCell>
                            {canEdit && !isSelf ? (
                              <AdminRoleEditor adminId={admin.id} currentRole={admin.role} />
                            ) : (
                              <span
                                className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${ROLE_BADGE_COLORS[admin.role]}`}
                              >
                                {ROLE_LABELS[admin.role]}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="hidden sm:table-cell">
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_BADGE_COLORS[admin.status]}`}
                            >
                              {admin.status === "ACTIVE" ? "Active" : "Deactivated"}
                            </span>
                          </TableCell>
                          <TableCell className="hidden md:table-cell">
                            {canEdit ? (
                              <AdminOrgAssignmentEditor
                                adminId={admin.id}
                                assignedOrgCount={admin.assignedOrgCount}
                              />
                            ) : (
                              <span className="text-sm">{admin.assignedOrgCount}</span>
                            )}
                          </TableCell>
                          {canEdit && (
                            <TableCell className="text-right">
                              {!isSelf && (
                                <AdminDeactivateButton
                                  adminId={admin.id}
                                  status={admin.status}
                                  role={admin.role}
                                />
                              )}
                            </TableCell>
                          )}
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
                {admins.length === 0 && (
                  <Empty>No admin accounts found.</Empty>
                )}
              </div>
            )}
          </div>
        </TabsContent>

        <TabsContent value="audit-log">
          <div className="pt-4">
            <AuditLogViewer />
          </div>
        </TabsContent>
      </Tabs>

      {canEdit && (
        <AdminInviteDialog open={inviteOpen} onOpenChange={setInviteOpen} />
      )}
    </>
  );
}
