import { logger } from "@/lib/logger";
import { listReadyMadeWorkSimulations } from "@/lib/simulation/ready-made";
import { getMembershipForUser } from "@/lib/server/organizations";
import { getUser } from "@/utils/auth";
import { NewSimulationPageClientLoader } from "./NewSimulationPageClientLoader";

export const dynamic = "force-dynamic";

export default async function NewSimulationPage() {
  let initialTemplates: Awaited<ReturnType<typeof listReadyMadeWorkSimulations>> =
    [];
  let initialError: string | null = null;

  try {
    const { userId } = await getUser();
    if (!userId) {
      initialError = "Unauthorized";
    } else {
      const membership = await getMembershipForUser(userId);
      initialTemplates = await listReadyMadeWorkSimulations({
        organizationId: membership.organizationId,
      });
    }
  } catch (error) {
    logger.error({ error: String(error) }, "Failed to load simulations");
    initialError = "Unable to load simulations.";
  }

  return (
    <NewSimulationPageClientLoader
      initialTemplates={initialTemplates}
      initialError={initialError}
    />
  );
}
