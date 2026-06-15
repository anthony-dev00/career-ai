import { notFound, redirect } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getSessionFromCookies } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  buildPreviewStateFromBlueprint,
  createAdminGenerationBatch,
} from "@/lib/admin/work-simulations";
import { TemplateVisibilityEditor } from "@/components/admin/work-simulations/TemplateVisibilityEditor";
import { SimulationLayoutShell } from "@/app/(dashboard)/simulations/[id]/simulation-layout-shell";
import { SceneDetailView } from "@/components/simulation/detail/SceneDetailView";
import {
  AdminPage,
  AdminPageHeader,
} from "@/components/admin/layout/AdminPage";

export default async function AdminWorkSimulationTemplatePage({
  params,
}: {
  params: Promise<{ templateId: string }>;
}) {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) {
    redirect("/admin/login");
  }

  const { templateId } = await params;
  const [template, organizations] = await prisma.$transaction([
    prisma.readyMadeWorkSimulation.findUnique({
      where: { id: templateId },
      include: {
        currentVersion: true,
        organizationAccesses: {
          include: { organization: { select: { id: true, name: true } } },
          orderBy: { organization: { name: "asc" } },
        },
      },
    }),
    prisma.organization.findMany({
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    }),
  ]);

  if (!template) {
    notFound();
  }
  const blueprint = template.currentVersion?.payload ?? template.blueprint;
  const previewBasePath = `/admin/work-simulations/templates/${templateId}/preview`;
  const initialPreviewState = buildPreviewStateFromBlueprint({
    templateId,
    cluster: template.cluster,
    role: template.role,
    name: template.name,
    description: template.description,
    goal: template.goal,
    blueprint,
  });
  const firstTaskId = initialPreviewState.tasks[0]?.id;
  const firstSceneId = initialPreviewState.tasks[0]?.scenes[0]?.id;

  async function regenerateAction(formData: FormData) {
    "use server";

    const admin = await getSessionFromCookies("admin");
    if (!admin?.user?.isAdmin) {
      redirect("/admin/login");
    }

    const cluster = String(formData.get("cluster") ?? "").trim();
    const role = String(formData.get("role") ?? "").trim();
    const visibilityMode = String(formData.get("visibilityMode") ?? "ALL_ORGS");
    const organizationIdsRaw = String(formData.get("organizationIds") ?? "");
    const organizationIds = organizationIdsRaw
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean);

    const batchId = await createAdminGenerationBatch({
      adminId: admin.user.id,
      applyVisibility: {
        visibilityMode:
          visibilityMode === "SELECTED_ORGS" ? "SELECTED_ORGS" : "ALL_ORGS",
        organizationIds,
      },
      rows: [
        {
          cluster,
          role,
          taskCount: 3,
        },
      ],
    });

    redirect(`/admin/work-simulations/generations/${batchId}`);
  }

  return (
    <AdminPage>
      <AdminPageHeader
        title={template.name ?? `${template.role} Simulation`}
        description={`${template.cluster} · ${template.role} · Variant ${template.variantIndex} · v${template.version}`}
        actions={
          <form action={regenerateAction}>
            <input type="hidden" name="cluster" value={template.cluster} />
            <input type="hidden" name="role" value={template.role} />
            <input type="hidden" name="visibilityMode" value={template.visibilityMode} />
            <input
              type="hidden"
              name="organizationIds"
              value={template.organizationAccesses.map((entry) => entry.organizationId).join(",")}
            />
            <Button type="submit">Regenerate</Button>
          </form>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle>Visibility & Organization Access</CardTitle>
        </CardHeader>
        <CardContent>
          <TemplateVisibilityEditor
            templateId={template.id}
            organizations={organizations}
            initialOrganizationIds={template.organizationAccesses.map((entry) => entry.organizationId)}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Preview</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-[50vh] overflow-hidden rounded-md border bg-background md:h-[70vh]">
            <SimulationLayoutShell
              initialState={initialPreviewState}
              ownerId={session.user.id}
              mode="readonly"
              basePath={previewBasePath}
              resultsPath={previewBasePath}
            >
              {firstTaskId && firstSceneId ? (
                <SceneDetailView taskId={firstTaskId} sceneId={firstSceneId} />
              ) : null}
            </SimulationLayoutShell>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Template Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p><span className="font-medium">Description:</span> {template.description ?? "—"}</p>
          <p><span className="font-medium">Goal:</span> {template.goal ?? "—"}</p>
          <p>
            <span className="font-medium">Generated:</span>{" "}
            {template.generatedAt ? new Date(template.generatedAt).toLocaleString() : "—"}
          </p>
          <p>
            <span className="font-medium">Updated:</span> {new Date(template.updatedAt).toLocaleString()}
          </p>
        </CardContent>
      </Card>

    </AdminPage>
  );
}
