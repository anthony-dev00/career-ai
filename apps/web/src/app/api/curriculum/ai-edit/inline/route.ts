import { NextResponse } from "next/server";
import { generateText } from "ai";
import { z } from "zod";
import { SOURCE_MODULES } from "@thorneai/cost-sink";
import { withLLMSpan } from "@thorneai/logger";

import { getServerSession } from "@/lib/auth/server";
import { logger } from "@/lib/logger";
import { buildInlineEditPrompt } from "@/lib/curriculum/ai-edit-prompts";
import {
  apiKeyAvailable,
  resolveAiEditModel,
} from "@/lib/curriculum/ai-edit-model";

export const dynamic = "force-dynamic";

/**
 * Plan 5 Layer 1 — Inline selection AI edit proposal endpoint.
 *
 * Uses the Vercel AI SDK with provider switching: the model id comes
 * from AI_EDIT_MODEL → CURRICULUM_MODEL (format "<provider>/<model>")
 * and defaults to anthropic/claude-sonnet-4-6. The matching provider
 * package reads ANTHROPIC_API_KEY or OPENAI_API_KEY automatically.
 */
const BodySchema = z.object({
  selectedText: z.string().min(1),
  contextBefore: z.string().default(""),
  contextAfter: z.string().default(""),
  userPrompt: z.string().min(1).max(2000),
  reason: z.string().max(500).optional(),
  gradeLevel: z.number().int().min(1).max(16).optional(),
  lessonId: z.string().optional(),
});

const SYSTEM_PROMPT = [
  "You are a careful curriculum editor for career-readiness education.",
  "Rewrite only the [SELECTED] block in the user prompt.",
  "Preserve voice, reading level, and structural shape of the original.",
  "Return the replacement text only — no commentary, no markdown fences, no restated instruction.",
].join(" ");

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

  const userPrompt = buildInlineEditPrompt(input);
  const startedAt = Date.now();

  try {
    const wrapped = await withLLMSpan(
      {
        system: resolved.provider,
        model: resolved.modelId,
        operation: "chat",
        tenantId: organizationId ?? "unknown",
        userId,
        promptTemplate: "curriculum-ai-edit-inline",
        sourceModule: SOURCE_MODULES.CURRICULUM_AI_EDIT_INLINE,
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
    const replacement = wrapped.text.trim();
    const latencyMs = Date.now() - startedAt;

    logger.info(
      {
        userId,
        lessonId: input.lessonId,
        promptLen: input.userPrompt.length,
        selectionLen: input.selectedText.length,
        replacementLen: replacement.length,
        provider: resolved.provider,
        model: resolved.modelId,
        latencyMs,
      },
      "[ai-edit:inline:ok]",
    );

    if (!replacement) {
      return NextResponse.json({ error: "empty_response" }, { status: 502 });
    }
    return NextResponse.json(
      { replacement, provider: resolved.provider, model: resolved.modelId },
      { status: 200 },
    );
  } catch (err) {
    logger.error(
      { userId, lessonId: input.lessonId, err },
      "[ai-edit:inline:error]",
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
