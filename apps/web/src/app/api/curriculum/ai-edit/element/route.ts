import { NextResponse } from "next/server";
import { generateText } from "ai";
import { z } from "zod";
import { SOURCE_MODULES } from "@thorneai/cost-sink";
import { withLLMSpan } from "@thorneai/logger";

import { getServerSession } from "@/lib/auth/server";
import { logger } from "@/lib/logger";
import { buildElementEditPrompt } from "@/lib/curriculum/ai-edit-prompts";
import {
  apiKeyAvailable,
  resolveAiEditModel,
} from "@/lib/curriculum/ai-edit-model";

export const dynamic = "force-dynamic";

/**
 * Plan 5 Layer 2 — Per-element AI edit proposal endpoint.
 *
 * Uses the Vercel AI SDK with provider switching (same env rules as
 * the inline endpoint). We ask the model for a single JSON object
 * whose top-level `type` matches the original's Plate shape, then
 * parse text output and validate shape.
 */
const BodySchema = z.object({
  elementType: z.string().min(1),
  element: z.record(z.unknown()),
  action: z.enum(["regenerate", "harder", "easier", "replace", "rewrite"]),
  userPrompt: z.string().max(2000).optional(),
  reason: z.string().max(500).optional(),
  lessonId: z.string().optional(),
  lessonContext: z.string().max(4000).optional(),
});

const SYSTEM_PROMPT = [
  "You are a careful curriculum editor for career-readiness education.",
  "Produce a single replacement element as a JSON object that matches",
  "the original's Plate shape exactly (same top-level `type` and nested",
  "structure). Return JSON only — no markdown fences, no commentary.",
].join(" ");

function tryParseJson(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim().replace(/^```(?:json)?\s*|\s*```$/g, "");
  try {
    const parsed = JSON.parse(trimmed);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const session = await getServerSession();
  const userId = session?.user?.id ?? null;
  const organizationId = session?.user?.organizationId ?? null;
  if (!userId) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return NextResponse.json({ error: "invalid_json" }, { status: 400 });
  }

  const parsed = BodySchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "invalid_body", details: parsed.error.flatten() },
      { status: 400 },
    );
  }
  const input = parsed.data;

  const resolved = resolveAiEditModel();
  if (!apiKeyAvailable(resolved.provider)) {
    return NextResponse.json(
      {
        error: "provider_key_missing",
        provider: resolved.provider,
        message: `${resolved.provider.toUpperCase()}_API_KEY is not configured for model ${resolved.modelId}.`,
      },
      { status: 503 },
    );
  }

  const userPrompt = buildElementEditPrompt({
    elementType: input.elementType,
    elementJson: JSON.stringify(input.element, null, 2),
    action: input.action,
    userPrompt: input.userPrompt,
    reason: input.reason,
    lessonContext: input.lessonContext,
  });
  const startedAt = Date.now();

  try {
    const wrapped = await withLLMSpan(
      {
        system: resolved.provider,
        model: resolved.modelId,
        operation: "chat",
        tenantId: organizationId ?? "unknown",
        userId,
        promptTemplate: "curriculum-ai-edit-element",
        sourceModule: SOURCE_MODULES.CURRICULUM_AI_EDIT_ELEMENT,
      },
      async () => {
        const r = await generateText({
          model: resolved.model,
          system: SYSTEM_PROMPT,
          prompt: userPrompt,
          temperature: 0.4,
        });
        return {
          text: r.text ?? "",
          inputTokens: r.usage?.inputTokens,
          outputTokens: r.usage?.outputTokens,
          finishReason: r.finishReason,
        };
      },
    );
    const content = wrapped.text;
    const proposal = tryParseJson(content);
    const latencyMs = Date.now() - startedAt;

    logger.info(
      {
        userId,
        lessonId: input.lessonId,
        elementType: input.elementType,
        action: input.action,
        provider: resolved.provider,
        model: resolved.modelId,
        latencyMs,
        parseOk: !!proposal,
      },
      "[ai-edit:element:ok]",
    );

    if (!proposal) {
      return NextResponse.json(
        { error: "parse_failed", raw: content },
        { status: 502 },
      );
    }
    return NextResponse.json(
      {
        proposal,
        elementType: input.elementType,
        provider: resolved.provider,
        model: resolved.modelId,
      },
      { status: 200 },
    );
  } catch (err) {
    logger.error(
      { userId, lessonId: input.lessonId, err },
      "[ai-edit:element:error]",
    );
    return NextResponse.json(
      {
        error: "llm_error",
        message: err instanceof Error ? err.message : String(err),
      },
      { status: 502 },
    );
  }
}
