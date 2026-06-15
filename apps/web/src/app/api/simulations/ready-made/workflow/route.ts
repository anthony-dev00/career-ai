import { NextRequest, NextResponse } from "next/server";

import {
  ReadyMadeWorkSimulationWorkflowTriggerSchema,
} from "@thorneai/types/simulations";

import { logger } from "@/lib/logger";
import { triggerSimulationGenerationWorkflow } from "@/lib/simulation/ai";
import { recordSimulationWorkflowRunAccess } from "@/lib/simulation/workflow-access";
import { getUser } from "@/utils/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const READY_MADE_WORKFLOW_TRIGGER_ENABLED =
  process.env.ENABLE_READY_MADE_WORKFLOW_TRIGGER === "true";

export async function POST(request: NextRequest) {
  try {
    if (!READY_MADE_WORKFLOW_TRIGGER_ENABLED) {
      return NextResponse.json(
        {
          error:
            "Ready-made simulation generation is currently disabled for end users.",
        },
        { status: 403 },
      );
    }

    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = ReadyMadeWorkSimulationWorkflowTriggerSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          error: "Invalid request body",
          details: parsed.error.flatten(),
        },
        { status: 400 },
      );
    }

    const result = await triggerSimulationGenerationWorkflow({
      ...parsed.data,
      target: "READY_MADE_TEMPLATE",
      // Ready-made generation is global/template-oriented:
      // no completion email, no billing, and no generated-session billing flag.
      userId,
      ownershipScope: "GLOBAL",
      visibilityScope: "GLOBAL",
      notifyCompletionEmail: false,
      isGenerated: false,
      skipBilling: true,
    });

    if (result.triggered && result.run) {
      void recordSimulationWorkflowRunAccess({
        workflowId: result.run.workflowId,
        runId: result.run.runId,
        workflowName: result.run.workflowId,
        resourceType: "READY_MADE_TEMPLATE",
        resourceId: `${parsed.data.cluster}:${parsed.data.role}`,
        userId: result.run.userId ?? null,
        organizationId: result.run.organizationId ?? null,
        ownershipScope: result.run.ownershipScope,
        visibilityScope: result.run.visibilityScope,
      }).catch((error) => {
        logger.error({ error: String(error) }, "[simulations][ready-made] Failed to persist workflow run access");
      });
    }

    return NextResponse.json(result, { status: 202 });
  } catch (error) {
    logger.error({ error: String(error) }, "[simulations][ready-made] Failed to trigger ready-made workflow");
    return NextResponse.json(
      { error: "Failed to trigger ready-made workflow" },
      { status: 500 },
    );
  }
}
