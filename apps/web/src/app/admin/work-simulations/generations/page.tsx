import { redirect } from "next/navigation";

import { getSessionFromCookies } from "@/lib/auth";
import { getAdminGenerationBatches } from "@/lib/admin/work-simulations";
import { GenerationBatchesPageClient } from "@/components/admin/work-simulations/GenerationBatchesPageClient";

export default async function AdminWorkSimulationGenerationsPage() {
  const session = await getSessionFromCookies("admin");
  if (!session?.user?.isAdmin) {
    redirect("/admin/login");
  }

  const items = await getAdminGenerationBatches();
  return <GenerationBatchesPageClient initialItems={items} />;
}
