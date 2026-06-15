import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getSubscriptionToken } from "@inngest/realtime";

import { logger } from "@/lib/logger";
import { inngestClient } from "@/lib/inngest/client";
import {
  findLatestSessionWorkflowRunAccess,
  findWorkflowRunAccessByIds,
} from "@/lib/simulation/workflow-access";
import { getMembershipForUser } from "@/lib/server/organizations";
import { getUser } from "@/utils/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const tokenRequestSchema = z
  .object({
    sessionId: z.string().min(1),
    workflowId: z.string().min(1).optional(),
    runId: z.string().min(1).optional(),
  })
  .superRefine((value, ctx) => {
    if ((value.workflowId && !value.runId) || (!value.workflowId && value.runId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "workflowId and runId must be provided together.",
        path: ["runId"],
      });
    }
  });

export async function POST(request: NextRequest) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const parsed = tokenRequestSchema.parse(body);

    const runAccess =
      parsed.workflowId && parsed.runId
        ? await findWorkflowRunAccessByIds({
            workflowId: parsed.workflowId,
            runId: parsed.runId,
          })
        : await findLatestSessionWorkflowRunAccess(parsed.sessionId);

    if (!runAccess) {
      return NextResponse.json({ error: "Workflow run not found" }, { status: 404 });
    }

    if (
      runAccess.resourceType !== "SESSION" ||
      runAccess.resourceId !== parsed.sessionId
    ) {
      return NextResponse.json({ error: "Workflow run does not match session" }, { status: 400 });
    }

    if (runAccess.visibilityScope === "INDIVIDUAL") {
      if (!runAccess.userId || runAccess.userId !== userId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    if (runAccess.visibilityScope === "TENANT") {
      if (!runAccess.organizationId) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }

      try {
        await getMembershipForUser(userId, runAccess.organizationId);
      } catch {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 });
      }
    }

    // GLOBAL visibility still requires authentication (already enforced above).
    const channel = `workflow:${runAccess.workflowId}:${runAccess.runId}`;
    const token = await getSubscriptionToken(inngestClient, {
      channel,
      topics: ["watch"],
    });

    return NextResponse.json({
      token,
      workflowId: runAccess.workflowId,
      runId: runAccess.runId,
    });
  } catch (error) {
    logger.error({ error: String(error) }, "[simulations] Failed to create realtime token");
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Invalid request body", details: error.flatten() },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { error: "Failed to create realtime token" },
      { status: 500 },
    );
  }
}
