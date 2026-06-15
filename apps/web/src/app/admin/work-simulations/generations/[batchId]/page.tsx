import { notFound, redirect } from "next/navigation";

import { getSessionFromCookies } from "@/lib/auth";
import { getAdminGenerationBatch } from "@/lib/admin/work-simulations";
import { GenerationMonitorClient } from "@/components/admin/work-simulations/GenerationMonitorClient";

export default async function AdminWorkSimulationBatchPage({
  params,
}: {
  params: Promise<{ batchId: string }>;
}) {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) {
    redirect("/admin/login");
  }

  const { batchId } = await params;
  const payload = await getAdminGenerationBatch(batchId);

  if (!payload) {
    notFound();
  }

  return (
    <GenerationMonitorClient
      batchId={batchId}
      initialBatch={payload.batch}
      initialItems={payload.items}
    />
  );
}
