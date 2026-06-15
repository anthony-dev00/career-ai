import { prisma } from "@thorneai/db";
import { workSimulationLogger } from "../../../logger";

import { sendWorkSimulationReadyEmail } from "../integrations/resend";
import type { WorkSimulationRunInput } from "../runtime";
import { consumeCredits, normalizeErrorForLogging } from "../../credits/billing";

export async function handlePostCompletionSideEffects(
  input: WorkSimulationRunInput,
) {
  if (input.notifyCompletionEmail) {
    await sendWorkSimulationCompletionEmailOnce(input.sessionId);
  }

  if (!input.skipBilling && input.isGenerated) {
    await chargeWorkSimulation(input.sessionId);
  }
}

async function sendWorkSimulationCompletionEmailOnce(sessionId: string) {
  try {
    const jobRecord = await prisma.simulationGenerationJob.findUnique({
      where: { sessionId },
      select: { completionEmailSentAt: true },
    });

    if (jobRecord?.completionEmailSentAt) {
      return;
    }

    const session = await prisma.simulationSession.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        name: true,
        cluster: true,
        role: true,
        user: {
          select: {
            email: true,
            name: true,
          },
        },
        tasks: {
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            scenes: {
              orderBy: { createdAt: "asc" },
              select: { id: true },
              take: 1,
            },
          },
          take: 1,
        },
      },
    });

    if (!session?.user?.email) {
      return;
    }

    const baseUrl =
      process.env.NEXT_PUBLIC_APP_URL ??
      process.env.APP_URL ??
      "http://localhost:3000";

    const overviewUrl = `${baseUrl}/simulations/${session.id}`;
    const firstTask = session.tasks[0] ?? null;
    const firstScene = firstTask?.scenes[0] ?? null;

    const firstSceneUrl =
      firstTask && firstScene
        ? `${baseUrl}/simulations/${session.id}/${firstTask.id}/${firstScene.id}`
        : null;

    await sendWorkSimulationReadyEmail({
      to: session.user.email,
      name: session.user.name ?? "there",
      sessionName: session.name ?? session.role ?? "Work simulation",
      cluster: session.cluster ?? null,
      role: session.role ?? null,
      overviewUrl,
      firstSceneUrl,
    });

    await prisma.simulationGenerationJob.update({
      where: { sessionId },
      data: {
        completionEmailSentAt: new Date(),
        completionEmailError: null,
      },
    });
  } catch (error) {
    workSimulationLogger.error("[Mastra][work-simulation] Failed to send completion email.", {
      sessionId,
      error: normalizeErrorForLogging(error),
    });

    await prisma.simulationGenerationJob.update({
      where: { sessionId },
      data: {
        completionEmailError:
          error instanceof Error ? error.message : String(error),
      },
    });
  }
}

async function chargeWorkSimulation(sessionId: string) {
  try {
    const session = await prisma.simulationSession.findUnique({
      where: { id: sessionId },
      select: { organizationId: true, userId: true },
    });

    if (!session) {
      return;
    }

    await consumeCredits({
      userId: session.userId,
      organizationId: session.organizationId,
      feature: "work_simulation",
      description: `Simulation ${sessionId}`,
      metadata: { sessionId },
      allowWhenOverdrawn: true,
    });
  } catch (error) {
    workSimulationLogger.error("[Mastra][work-simulation] Failed to bill work_simulation.", {
      sessionId,
      error: normalizeErrorForLogging(error),
    });
  }
}
