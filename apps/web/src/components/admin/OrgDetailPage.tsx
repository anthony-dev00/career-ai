"use client";

import { useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { ScrollText } from "lucide-react";

import { AdjustDialog } from "@/components/admin/pool/AdjustDialog";
import { AlertsTab } from "@/components/admin/pool/AlertsTab";
import { PoolAnalyticsTab } from "@/components/admin/pool/PoolAnalyticsTab";
import { PoolMembersTab } from "@/components/admin/pool/PoolMembersTab";
import { PoolSettingsTab } from "@/components/admin/pool/PoolSettingsTab";
import { PoolSummaryCard } from "@/components/admin/pool/PoolSummaryCard";
import { PoolTransactionsTab } from "@/components/admin/pool/PoolTransactionsTab";
import { RateLimitsTab } from "@/components/admin/pool/RateLimitsTab";
import { TopUpDialog } from "@/components/admin/pool/TopUpDialog";
import { DeleteOrganizationButton } from "@/components/admin/DeleteOrganizationButton";
import { MembersTable } from "@/components/admin/MembersTable";
import { OrganizationForm } from "@/components/admin/OrganizationForm";
import { OrganizationInvitesPanel } from "@/components/admin/OrganizationInvitesPanel";
import { UserInviteForm } from "@/components/admin/UserInviteForm";
import { BulkInviteCard } from "@/components/invites/BulkInviteCard";
import { useAdminRbac } from "@/components/admin/providers/AdminRbacProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  AdminPage,
  AdminPageHeader,
  AdminPageSection,
} from "@/components/admin/layout/AdminPage";
import { adminApi } from "@/lib/admin/api/client";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";
import type {
  AdminInvitesResponse,
  AdminOrganizationDetailResponse,
} from "@/lib/admin/api/schemas";
import { cn } from "@/lib/utils";

interface OrgDetailPageProps {
  organizationId: string;
  initialData: AdminOrganizationDetailResponse;
  canViewMembers: boolean;
  canInviteMembers: boolean;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function buildInitialInvitesData(
  organizationId: string,
  organizationName: string,
  invites: AdminOrganizationDetailResponse["organization"]["invites"],
): AdminInvitesResponse {
  const pendingInvites = invites.filter(
    (invite) => new Date(invite.expiresAt).getTime() > Date.now(),
  );

  return {
    invites: pendingInvites.map((invite) => ({
        id: invite.id,
        email: invite.email,
        name: invite.name ?? "",
        organizationId,
        organizationName,
        expiresAt: invite.expiresAt,
        createdAt: invite.createdAt,
        redeemedAt: invite.redeemedAt,
        revokedAt: null,
        status: "pending" as const,
      })),
    meta: {
      page: 1,
      pageSize: 20,
      total: pendingInvites.length,
      totalPages: Math.max(1, Math.ceil(pendingInvites.length / 20)),
    },
    filters: {
      organizationId,
      status: "pending" as const,
    },
  };
}

export function OrgDetailPage({
  organizationId,
  initialData,
  canViewMembers,
  canInviteMembers,
}: OrgDetailPageProps) {
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);

  const rbac = useAdminRbac();
  // Null guard for the rare race where the layout's no-rbac branch renders
  // this client component (expired session, stale tab, mid-deploy). The
  // layout will redirect to /admin/login on the next pass; until then,
  // treat the internal audit-log action as unavailable instead of crashing
  // the whole admin tab. The rest of the page renders normally — server
  // payload (initialData) will already be present from the SSR pass.
  // See AdminRbacProvider.useAdminRbac() jsdoc for the failure modes.
  const canViewOrgInternalAudit =
    rbac?.permissions.includes(PERMISSIONS.AUDIT_VIEW_ORG_INTERNAL) ?? false;

  const organizationQuery = useQuery({
    queryKey: adminQueryKeys.organizations.detail(organizationId),
    queryFn: () => adminApi.organizationDetail(organizationId),
    initialData,
    staleTime: 60_000,
  });

  const organization = organizationQuery.data.organization;
  const isPooled = organization.billingModel === "POOLED";

  const initialInvitesData = buildInitialInvitesData(
    organization.id,
    organization.name,
    organization.invites,
  );

  return (
    <AdminPage>
      <AdminPageHeader
        title={organization.name}
        description={`Created ${formatDate(organization.createdAt)}`}
        actions={
          <>
            {canViewOrgInternalAudit && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/admin/organizations/${organization.id}/audit`}>
                  <ScrollText className="mr-2 h-4 w-4" />
                  View this org&apos;s audit log
                </Link>
              </Button>
            )}
            <span
              className={cn(
                "rounded-full px-3 py-1 text-xs font-medium",
                isPooled
                  ? "bg-primary/10 text-primary"
                  : "bg-secondary/30 text-muted-foreground",
              )}
            >
              {isPooled ? "Pooled" : "Individual"}
            </span>
          </>
        }
      />

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          {canViewMembers && <TabsTrigger value="members">Members</TabsTrigger>}
          {isPooled && <TabsTrigger value="transactions">Transactions</TabsTrigger>}
          {isPooled && <TabsTrigger value="alerts">Alerts</TabsTrigger>}
          {canInviteMembers && <TabsTrigger value="invites">Invites</TabsTrigger>}
          {/*
            SSO tab deliberately NOT shown here. Per the FERPA-driven RBAC
            split: workspace admins observe; org admins act. Org SSO config,
            cert rotation, and role mappings live behind requireOrgAdmin
            (see permissions.ts — SSO_MANAGE is OWNER-only via
            ALL_PERMISSIONS, used only for the break-glass support tool).
          */}
          {isPooled && <TabsTrigger value="rate-limits">Rate Limits</TabsTrigger>}
          <TabsTrigger value="settings">Settings</TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          {isPooled ? (
            <div className="space-y-6">
              <PoolSummaryCard
                orgId={organization.id}
                onTopUp={() => setTopUpOpen(true)}
                onAdjust={() => setAdjustOpen(true)}
              />
              <PoolAnalyticsTab orgId={organization.id} />
            </div>
          ) : (
            <Card className="rounded-xl border border-border bg-white shadow-sm">
              <CardHeader>
                <CardTitle>Billing overview</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-lg border border-border bg-secondary/30 p-4">
                    <p className="text-xs text-muted-foreground">Billing model</p>
                    <p className="mt-1 font-semibold text-foreground">Individual</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Each member has their own token wallet.
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/30 p-4">
                    <p className="text-xs text-muted-foreground">Monthly tokens (per user)</p>
                    <p className="mt-1 font-semibold text-foreground">
                      {organization.tokensMonthly.toLocaleString()}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      Allocated to each member individually.
                    </p>
                  </div>
                  <div className="rounded-lg border border-border bg-secondary/30 p-4">
                    <p className="text-xs text-muted-foreground">Start date</p>
                    <p className="mt-1 font-semibold text-foreground">
                      {formatDate(organization.tokenStartDate)}
                    </p>
                  </div>
                  {organization.tokenEndDate ? (
                    <div className="rounded-lg border border-border bg-secondary/30 p-4">
                      <p className="text-xs text-muted-foreground">End date</p>
                      <p className="mt-1 font-semibold text-foreground">
                        {formatDate(organization.tokenEndDate)}
                      </p>
                    </div>
                  ) : (
                    <div className="rounded-lg border border-border bg-secondary/30 p-4">
                      <p className="text-xs text-muted-foreground">End date</p>
                      <p className="mt-1 font-semibold text-muted-foreground">Open-ended</p>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/*
          Defense-in-depth: gate the TabsContent on canViewMembers so a
          direct ?tab=members deep-link can't reveal the panel to a role
          that lost the perm. (The trigger above is also gated.)
        */}
        {canViewMembers && (
          <TabsContent value="members">
            {isPooled ? (
              <PoolMembersTab orgId={organization.id} organizationName={organization.name} />
            ) : (
              <Card className="rounded-xl border border-border bg-white shadow-sm">
                <CardHeader>
                  <CardTitle>Members</CardTitle>
                </CardHeader>
                <CardContent>
                  <MembersTable
                    members={organization.members}
                    organizationId={organization.id}
                  />
                </CardContent>
              </Card>
            )}
          </TabsContent>
        )}

        {isPooled && (
          <TabsContent value="transactions">
            <PoolTransactionsTab orgId={organization.id} />
          </TabsContent>
        )}

        {isPooled && (
          <TabsContent value="alerts">
            <AlertsTab orgId={organization.id} />
          </TabsContent>
        )}

        {/*
          FERPA boundary:
            - UserInviteForm here invites ORG_ADMIN ONLY (the form has no
              role picker; the API enforces role=ORG_ADMIN regardless of
              body). Workspace staff bootstrap the customer's own admin(s);
              the customer's admin then handles students/teachers from
              inside the organization portal.
            - OrganizationInvitesPanel below shows the existing invite
              audit listing (revoke / re-send live behind the org-admin
              gate, not here).
        */}
        {canInviteMembers && (
          <TabsContent value="invites">
            <AdminPageSection
              title="Invites"
              description={
                <>
                  Send invites to <strong>{organization.name}</strong>. Workspace
                  admins can invite ORG_ADMINs directly; STUDENT and TEACHER
                  rows go through bulk upload.
                </>
              }
            >
              <Tabs defaultValue="single">
                <TabsList>
                  <TabsTrigger value="single">Single org admin</TabsTrigger>
                  <TabsTrigger value="bulk">Bulk upload</TabsTrigger>
                  <TabsTrigger value="outstanding">
                    Outstanding
                  </TabsTrigger>
                </TabsList>

                <TabsContent value="single" className="pt-4">
                  <UserInviteForm
                    organizationId={organization.id}
                    organizationName={organization.name}
                    embedded
                  />
                </TabsContent>

                <TabsContent value="bulk" className="pt-4">
                  {/* Platform staff mass-invite path. Targets THIS org and
                      cross-posts each invite to AdminAuditLog so the Thorne
                      team has its own trail in addition to the org feed. */}
                  <BulkInviteCard
                    allowedRoles={["STUDENT", "TEACHER", "ORG_ADMIN"]}
                    organizationId={organization.id}
                    embedded
                  />
                </TabsContent>

                <TabsContent value="outstanding" className="pt-4">
                  <OrganizationInvitesPanel
                    organizationId={organization.id}
                    organizationName={organization.name}
                    initialData={initialInvitesData}
                    embedded
                  />
                </TabsContent>
              </Tabs>
            </AdminPageSection>
          </TabsContent>
        )}

        {isPooled && (
          <TabsContent value="rate-limits">
            <RateLimitsTab orgId={organization.id} />
          </TabsContent>
        )}

        <TabsContent value="settings">
          <div className="space-y-8">
            <OrganizationForm
              key={`organization-form-${organization.updatedAt}`}
              mode="edit"
              organization={{
                id: organization.id,
                name: organization.name,
                tokensMonthly: organization.tokensMonthly,
                tokenStartDate: organization.tokenStartDate,
                tokenEndDate: organization.tokenEndDate,
                billingModel: organization.billingModel,
                poolCreditsTotal: organization.creditPool?.creditsTotal ?? 0,
                overdraftPolicy: organization.creditPool?.overdraftPolicy ?? "SOFT",
                timezone: organization.timezone,
              }}
            />

            {isPooled && <PoolSettingsTab orgId={organization.id} />}

            <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-6">
              <h3 className="mb-1 text-sm font-semibold text-destructive">Danger Zone</h3>
              <p className="mb-4 text-xs text-muted-foreground">
                Permanently delete this organization and all associated member links and invite
                history. This action cannot be undone.
              </p>
              <DeleteOrganizationButton
                organizationId={organization.id}
                organizationName={organization.name}
              />
            </div>
          </div>
        </TabsContent>
      </Tabs>

      {isPooled && (
        <>
          <TopUpDialog
            orgId={organization.id}
            open={topUpOpen}
            onOpenChange={setTopUpOpen}
          />
          <AdjustDialog
            orgId={organization.id}
            open={adjustOpen}
            onOpenChange={setAdjustOpen}
          />
        </>
      )}
    </AdminPage>
  );
}
