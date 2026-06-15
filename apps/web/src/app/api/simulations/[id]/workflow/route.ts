import { NextRequest, NextResponse } from "next/server";

import { WorkSimulationWorkflowTriggerSchema } from "@thorneai/types/simulations";

import { logger } from "@/lib/logger";
import { triggerSimulationGenerationWorkflow } from "@/lib/simulation/ai";
import { recordSimulationWorkflowRunAccess } from "@/lib/simulation/workflow-access";
import { loadSimulationState } from "@/lib/simulation/state";
import { getUser } from "@/utils/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function readRequestBody(request: NextRequest) {
  const rawBody = await request.text();

  if (!rawBody.trim().length) {
    return {};
  }

  return JSON.parse(rawBody) as Record<string, unknown>;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id: sessionId } = await context.params;
    const body = await readRequestBody(request);
    const parsedTrigger = WorkSimulationWorkflowTriggerSchema.safeParse({
      sessionId,
      ...body,
    });

    if (!parsedTrigger.success) {
      return NextResponse.json(
        {
          error: "Invalid request body",
          details: parsedTrigger.error.flatten(),
        },
        { status: 400 },
      );
    }

    const state = await loadSimulationState(sessionId, userId);
    if (!state) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    const result = await triggerSimulationGenerationWorkflow({
      target: "SESSION",
      sessionId,
      userId,
      cluster: state.session.cluster ?? null,
      role: state.session.role ?? null,
      taskCount: parsedTrigger.data.taskCount,
      isGenerated: parsedTrigger.data.isGenerated,
      skipBilling: false,
      notifyCompletionEmail: parsedTrigger.data.notifyCompletionEmail,
      ownershipScope: "TENANT",
      visibilityScope: "INDIVIDUAL",
    });

    if (result.triggered && result.run) {
      await recordSimulationWorkflowRunAccess({
        workflowId: result.run.workflowId,
        runId: result.run.runId,
        workflowName: result.run.workflowId,
        resourceType: "SESSION",
        resourceId: sessionId,
        userId,
        organizationId: null,
        ownershipScope: "TENANT",
        visibilityScope: "INDIVIDUAL",
      });
    }

    return NextResponse.json(result, { status: 202 });
  } catch (error) {
    logger.error({ error: String(error) }, "[simulations] Failed to trigger work simulation workflow");

    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "Request body must be valid JSON" },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { error: "Failed to trigger work simulation workflow" },
      { status: 500 },
    );
  }
}
