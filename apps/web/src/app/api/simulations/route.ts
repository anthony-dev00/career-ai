import { NextResponse } from "next/server";
import { z } from "zod";

import { logger } from "@/lib/logger";
import { createSimulationSession } from "@/lib/simulation/manager";
import {
  cloneReadyMadeWorkSimulationToSession,
  markReadyMadeSimulationSessionCompletedJob,
} from "@/lib/simulation/ready-made";
import { triggerSimulationGenerationWorkflow } from "@/lib/simulation/ai";
import { recordSimulationWorkflowRunAccess } from "@/lib/simulation/workflow-access";
import { CAREER_CLUSTERS } from "@/types/simulations/data";
import { getMembershipForUser } from "@/lib/server/organizations";
import { getUser } from "@/utils/auth";
import { consumeCredits } from "@/lib/server/credits";
import {
  buildConcurrencyLimitErrorPayload,
  buildRateLimitErrorPayload,
  ConcurrencyLimitError,
  ContractExpiredError,
  MemberSuspendedError,
  PoolExhaustedError,
  RateLimitError,
  UserCapReachedError,
} from "@/lib/credits/errors";
import { sendWorkSimulationReadyEmail } from "@/lib/resend";
import { prisma } from "@/lib/prisma";

const createNewSimulationSchema = z.object({
  mode: z.literal("new"),
  cluster: z.string().min(1),
  role: z.string().min(1),
});

const createReadyMadeSimulationSchema = z.object({
  mode: z.literal("ready-made"),
  readyMadeId: z.string().min(1),
});

const createSimulationSchema = z.discriminatedUnion("mode", [
  createNewSimulationSchema,
  createReadyMadeSimulationSchema,
]);

const legacyCreateSimulationSchema = z.object({
  cluster: z.string().min(1),
  role: z.string().min(1),
});

const validClusters = new Set<string>(CAREER_CLUSTERS);

async function sendReadyMadeSimulationCompletionEmailOnce(sessionId: string) {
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
    logger.error({ error: String(error) }, "[simulations] Failed to send ready-made completion email");
    try {
      await prisma.simulationGenerationJob.update({
        where: { sessionId },
        data: {
          completionEmailError:
            error instanceof Error ? error.message : String(error),
        },
      });
    } catch (updateError) {
      logger.error({ error: String(updateError) }, "[simulations] Failed to persist ready-made completion email error");
    }
  }
}

export async function POST(request: Request) {
  try {
    const { userId } = await getUser();

    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = (() => {
      const next = createSimulationSchema.safeParse(body);
      if (next.success) return next.data;

      const legacy = legacyCreateSimulationSchema.safeParse(body);
      if (legacy.success) {
        return {
          mode: "new" as const,
          cluster: legacy.data.cluster,
          role: legacy.data.role,
        };
      }

      throw next.error;
    })();

    const membership = await getMembershipForUser(userId);
    await consumeCredits({
      userId,
      organizationId: membership.organizationId,
      feature: "work_simulation",
      description: "Work simulation preflight (no charge)",
      amountOverride: 0,
    });

    if (parsed.mode === "ready-made") {
      const cloned = await cloneReadyMadeWorkSimulationToSession({
        readyMadeId: parsed.readyMadeId,
        userId,
        organizationId: membership.organizationId,
      });

      if (!cloned) {
        return NextResponse.json(
          { error: "Ready-made simulation not found" },
          { status: 404 },
        );
      }

      await markReadyMadeSimulationSessionCompletedJob({
        sessionId: cloned.session.id,
        userId,
        message: "Ready-made simulation ready.",
      });

      try {
        await consumeCredits({
          userId,
          organizationId: membership.organizationId,
          feature: "work_simulation",
          description: `Ready-made simulation ${cloned.session.id}`,
          metadata: {
            sessionId: cloned.session.id,
            source: "ready_made",
            readyMadeId: cloned.template.id,
          },
          allowWhenOverdrawn: true,
        });
      } catch (billingError) {
        logger.error({ error: String(billingError) }, "[simulations] Failed to bill ready-made simulation");
      }

      void sendReadyMadeSimulationCompletionEmailOnce(cloned.session.id).catch(
        (error) => {
          logger.error({ error: String(error) }, "[simulations] Failed to queue ready-made completion email send");
        },
      );

      return NextResponse.json({ id: cloned.session.id }, { status: 201 });
    }

    if (!validClusters.has(parsed.cluster)) {
      return NextResponse.json(
        { error: "Invalid career cluster" },
        { status: 400 }
      );
    }

    const session = await createSimulationSession({
      userId,
      organizationId: membership.organizationId,
      cluster: parsed.cluster,
      role: parsed.role,
    });

    const workflow = await triggerSimulationGenerationWorkflow({
      target: "SESSION",
      sessionId: session.id,
      cluster: session.cluster ?? null,
      role: session.role ?? null,
      userId,
      organizationId: membership.organizationId,
      ownershipScope: "TENANT",
      visibilityScope: "INDIVIDUAL",
      isGenerated: true,
      skipBilling: false,
      notifyCompletionEmail: true,
    });

    if (!workflow.triggered || !workflow.run) {
      return NextResponse.json(
        { error: "Failed to start simulation generation workflow" },
        { status: 500 },
      );
    }

    await recordSimulationWorkflowRunAccess({
      workflowId: workflow.run.workflowId,
      runId: workflow.run.runId,
      workflowName: workflow.run.workflowId,
      resourceType: "SESSION",
      resourceId: session.id,
      userId,
      organizationId: membership.organizationId,
      ownershipScope: "TENANT",
      visibilityScope: "INDIVIDUAL",
    });

    return NextResponse.json(
      {
        id: session.id,
        workflowId: workflow.run.workflowId,
        runId: workflow.run.runId,
      },
      { status: 201 },
    );
  } catch (error) {
    logger.error({ error: String(error) }, "Failed to create simulation session");

    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid request body", details: error.flatten() },
        { status: 400 }
      );
    }

    if (error instanceof ContractExpiredError) {
      return NextResponse.json(
        { error: error.message, code: "CONTRACT_EXPIRED", expiredDate: error.expiredDate },
        { status: 403 },
      );
    }
    if (error instanceof MemberSuspendedError) {
      return NextResponse.json(
        { error: error.message, code: "MEMBER_SUSPENDED" },
        { status: 403 },
      );
    }
    if (error instanceof ConcurrencyLimitError) {
      return NextResponse.json(buildConcurrencyLimitErrorPayload(error), { status: 429 });
    }
    if (error instanceof RateLimitError) {
      return NextResponse.json(buildRateLimitErrorPayload(error), { status: 429 });
    }

    if (error instanceof PoolExhaustedError) {
      return NextResponse.json(
        { error: "POOL_EXHAUSTED", message: error.message },
        { status: 402 },
      );
    }

    if (error instanceof UserCapReachedError) {
      return NextResponse.json(
        {
          error: "USER_CAP_REACHED",
          message: error.message,
          resetsAt: error.resetsAt?.toISOString() ?? null,
        },
        { status: 429 },
      );
    }

    if (error instanceof Error && error.message === "INSUFFICIENT_CREDITS") {
      return NextResponse.json(
        {
          error:
            "Your Thorne Token balance is overdrawn. Top up before starting a new work simulation.",
        },
        { status: 402 },
      );
    }

    return NextResponse.json(
      { error: "Failed to create simulation session" },
      { status: 500 }
    );
  }
}
