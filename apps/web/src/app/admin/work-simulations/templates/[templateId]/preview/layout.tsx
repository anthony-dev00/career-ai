import type { ReactNode } from "react";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { getSessionFromCookies } from "@/lib/auth";
import {
  buildPreviewStateFromBlueprint,
  getTemplateDetail,
} from "@/lib/admin/work-simulations";
import { SimulationLayoutShell } from "@/app/(dashboard)/simulations/[id]/simulation-layout-shell";

export default async function AdminTemplatePreviewLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ templateId: string }>;
}) {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) {
    redirect("/admin/login");
  }

  const { templateId } = await params;
  const template = await getTemplateDetail(templateId);
  if (!template) {
    notFound();
  }

  const blueprint = template.currentVersion?.payload ?? template.blueprint;
  const initialState = buildPreviewStateFromBlueprint({
    templateId,
    cluster: template.cluster,
    role: template.role,
    name: template.name,
    description: template.description,
    goal: template.goal,
    blueprint,
  });

  const previewBasePath = `/admin/work-simulations/templates/${templateId}/preview`;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between rounded-md border bg-white px-4 py-3">
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">Read-only Preview</p>
          <p className="text-sm font-medium text-slate-900">
            {template.name ?? `${template.role} Simulation`} · {template.cluster}
          </p>
        </div>
        <Link
          href={`/admin/work-simulations/templates/${templateId}`}
          className="text-sm text-blue-700 underline"
        >
          Back to template
        </Link>
      </div>
      <div className="h-[calc(100vh-220px)] overflow-hidden rounded-xl border bg-background">
        <SimulationLayoutShell
          initialState={initialState}
          ownerId={session.user.id}
          mode="readonly"
          basePath={previewBasePath}
          resultsPath={previewBasePath}
        >
          {children}
        </SimulationLayoutShell>
      </div>
    </div>
  );
}
