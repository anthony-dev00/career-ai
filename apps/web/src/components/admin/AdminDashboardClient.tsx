"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";

import { adminApi } from "@/lib/admin/api/client";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import type { AdminDashboardSummary } from "@/lib/admin/api/schemas";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { Empty } from "@/components/ui/empty";
import { useAdminRbac } from "@/components/admin/providers/AdminRbacProvider";
import { isOrgScoped } from "@/lib/admin/rbac/scope";
import {
  AdminPage,
  AdminPageHeader,
} from "@/components/admin/layout/AdminPage";

function formatStatus(status: string) {
  return status.replace(/_/g, " ");
}

// Convert UPPER_SNAKE_CASE enum values (e.g. CurriculumModelType
// "FIFTY_TWO_WEEK") to title case ("Fifty Two Week"). formatStatus() is
// only safe for already-lowercase batch statuses.
function formatEnumLabel(value: string) {
  return value
    .replace(/_/g, " ")
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function AdminDashboardClient({
  initialSummary,
}: {
  initialSummary?: AdminDashboardSummary;
}) {
  // ── Hooks must run unconditionally (rules-of-hooks) ──────────────
  const rbac = useAdminRbac();
  const summaryQuery = useQuery({
    queryKey: adminQueryKeys.dashboard.summary(),
    queryFn: adminApi.dashboardSummary,
    ...(initialSummary !== undefined && { initialData: initialSummary }),
    staleTime: 60_000,
    // Suppress the request during the rbac-null race (expired session /
    // stale tab) so we don't fire a doomed admin API call that would 401.
    enabled: rbac !== null,
  });

  // Null guard AFTER hooks — layout's no-rbac branch (expired session /
  // stale tab / mid-deploy race) may render this without a provider.
  // Render nothing until layout redirect lands rather than crash the
  // admin tab. See AdminRbacProvider.useAdminRbac() jsdoc.
  if (!rbac) return null;
  const { role } = rbac;
  const orgScoped = isOrgScoped(role);

  const summary = summaryQuery.data;

  const scopeNote = orgScoped ? (
    <Alert data-testid="dashboard-org-scope-note">
      <AlertDescription>
        Showing data for your assigned organizations only.
      </AlertDescription>
    </Alert>
  ) : null;

  if (!summary) {
    return (
      <AdminPage>
        <AdminPageHeader title="Admin Dashboard" />
        {scopeNote}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="pt-6">
                <Skeleton className="h-8 w-16" />
              </CardContent>
            </Card>
          ))}
        </div>
      </AdminPage>
    );
  }

  return (
    <AdminPage>
      <AdminPageHeader
        title="Admin Dashboard"
        description="Overview of organizations, invites, curriculum, and generation operations."
      />

      {scopeNote}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Organizations</CardTitle>
          </CardHeader>
          <CardContent>
            {summaryQuery.isFetching ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <p className="text-2xl font-semibold">{summary.kpis.organizations}</p>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Members</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{summary.kpis.members}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Pending Invites</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{summary.kpis.pendingInvites}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Active Batches</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-semibold">{summary.kpis.activeGenerationBatches}</p>
          </CardContent>
        </Card>
      </div>

      {summary.curriculum ? (
        <div
          className="grid gap-4 sm:grid-cols-3"
          data-testid="dashboard-curriculum-kpis"
        >
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">
                Curriculum Templates
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold">
                {summary.curriculum.kpis.templates}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">
                Curriculum Units
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold">
                {summary.curriculum.kpis.units}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Lessons</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-2xl font-semibold">
                {summary.curriculum.kpis.lessons}
              </p>
            </CardContent>
          </Card>
        </div>
      ) : null}

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Organizations</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {summary.recentOrganizations.length === 0 ? (
              <Empty>No organizations found.</Empty>
            ) : (
              summary.recentOrganizations.map((organization) => (
                <div key={organization.id} className="rounded-md border p-3">
                  <p className="font-medium">{organization.name}</p>
                  <p className="text-xs text-muted-foreground">
                    Members: {organization.membersCount}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Created {new Date(organization.createdAt).toLocaleDateString()}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recent Invites</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {summary.recentInvites.length === 0 ? (
              <Empty>No invites found.</Empty>
            ) : (
              summary.recentInvites.map((invite) => (
                <div key={invite.id} className="rounded-md border p-3">
                  <p className="truncate font-medium" title={invite.email}>{invite.email}</p>
                  <p className="truncate text-xs text-muted-foreground" title={invite.organizationName}>{invite.organizationName}</p>
                  <div className="mt-1 flex items-center gap-2">
                    <Badge variant="outline" className="capitalize">
                      {invite.status}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      Expires {new Date(invite.expiresAt).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {summary.curriculum ? (
          <Card data-testid="dashboard-recent-curriculum">
            <CardHeader>
              <CardTitle className="text-base">
                Recent Curriculum Templates
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {summary.curriculum.recentTemplates.length === 0 ? (
                <Empty>No curriculum templates found.</Empty>
              ) : (
                summary.curriculum.recentTemplates.map((template) => (
                  <Link
                    key={template.id}
                    href="/admin/curriculum"
                    className="block rounded-md border p-3 transition hover:bg-muted/40"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-medium" title={template.name}>
                        {template.name}
                      </p>
                      <Badge variant="outline" className="capitalize">
                        {template.isPublished ? "published" : "draft"}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatEnumLabel(template.modelType)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Updated{" "}
                      {new Date(template.updatedAt).toLocaleDateString()}
                    </p>
                  </Link>
                ))
              )}
            </CardContent>
          </Card>
        ) : null}

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Generation Batches</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {summary.generationBatches.length === 0 ? (
              <Empty>No recent generation batches.</Empty>
            ) : (
              summary.generationBatches.map((batch) => (
                <Link
                  key={batch.id}
                  href={`/admin/work-simulations/generations/${batch.id}`}
                  className="block rounded-md border p-3 transition hover:bg-muted/40"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-medium text-muted-foreground">{batch.id.slice(0, 10)}</p>
                    <Badge variant="outline">{formatStatus(batch.status)}</Badge>
                  </div>
                  <Progress value={batch.progressPercent} className="h-2" />
                  <p className="mt-2 text-xs text-muted-foreground">
                    {batch.completedItems}/{batch.totalItems} completed · {batch.failedItems} failed
                  </p>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
        <Link
          href="/admin/organizations"
          className="rounded-lg border bg-background p-4 shadow-sm transition hover:border-primary md:p-6"
        >
          <h2 className="text-lg font-semibold">Organizations</h2>
          <p className="text-sm text-muted-foreground">View, filter, and manage organizations.</p>
        </Link>
        <Link
          href="/admin/organizations/new"
          className="rounded-lg border bg-background p-4 shadow-sm transition hover:border-primary md:p-6"
        >
          <h2 className="text-lg font-semibold">New Organization</h2>
          <p className="text-sm text-muted-foreground">Create a workspace and assign budgets.</p>
        </Link>
        <Link
          href="/admin/work-simulations"
          className="rounded-lg border bg-background p-4 shadow-sm transition hover:border-primary md:p-6"
        >
          <h2 className="text-lg font-semibold">Work Simulations</h2>
          <p className="text-sm text-muted-foreground">Manage templates and generation batches.</p>
        </Link>
        {summary.curriculum ? (
          <Link
            href="/admin/curriculum"
            className="rounded-lg border bg-background p-4 shadow-sm transition hover:border-primary md:p-6"
          >
            <h2 className="text-lg font-semibold">Curriculum</h2>
            <p className="text-sm text-muted-foreground">
              Browse templates, units, weeks, and lessons.
            </p>
          </Link>
        ) : null}
      </div>
    </AdminPage>
  );
}
