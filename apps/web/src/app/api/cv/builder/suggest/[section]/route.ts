import { SOURCE_MODULES } from "@thorneai/cost-sink";
import { UserStatus } from "@thorneai/db";
import { withStreamingLLMSpan } from "@thorneai/logger";
import type { CvBuilderSectionId } from "@thorneai/types/cv";
import { NextRequest, NextResponse } from "next/server";
import { zodTextFormat } from "openai/helpers/zod";
import { z } from "zod";
import { getServerSession } from "@/lib/auth/server";
import {
  BUILDER_SUGGEST_MODEL,
  getBuilderSuggestionContext,
} from "@/lib/cv/builderSuggest";
import {
  BUILDER_SECTION_LABELS,
  BuilderSuggestionRequestSchema,
  CV_BUILDER_SECTION_IDS,
  createBuilderInputChecksum,
  getBuilderModelOutputSchema,
} from "@/lib/cv/builderSuggestions";
import { toInputMessage } from "@/lib/openai/messages";
import { getOpenAIClient } from "@/lib/openai";
import { prisma } from "@/lib/prisma";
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
import { consumeFractionalCredits } from "@/lib/server/credits";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SECTION_PROMPTS: Record<
  CvBuilderSectionId,
  {
    formatName: string;
    maxOutputTokens: number;
    instructions: string[];
  }
> = {
  contact: {
    formatName: "CVBuilderContactSuggestion",
    maxOutputTokens: 700,
    instructions: [
      "Normalize formatting and presentation for contact information.",
      "Never invent or replace contact facts such as email, phone, location, URLs, or name.",
      "If a contact field is missing or unclear, preserve it and mention the gap in notes instead.",
    ],
  },
  summary: {
    formatName: "CVBuilderSummarySuggestion",
    maxOutputTokens: 700,
    instructions: [
      "Improve the summary and highlights using recruiter-friendly wording.",
      "Infer positioning only from evidence in the provided atoms and analysis.",
      "Keep the tone concise, specific, and ATS-friendly.",
    ],
  },
  experience: {
    formatName: "CVBuilderExperienceSuggestion",
    maxOutputTokens: 1800,
    instructions: [
      "Improve each work experience entry independently.",
      "Rewrite responsibilities to be concise, outcome-oriented, and ATS-friendly.",
      "Low-risk placeholders like [Add quantified outcome] are allowed only inside narrative bullet fields.",
      "Never invent employers, role names, dates, or employment type facts.",
    ],
  },
  education: {
    formatName: "CVBuilderEducationSuggestion",
    maxOutputTokens: 1200,
    instructions: [
      "Standardize education wording and tidy coursework or honors lists.",
      "Never invent institutions, degrees, dates, GPA, or honors.",
    ],
  },
  skills: {
    formatName: "CVBuilderSkillsSuggestion",
    maxOutputTokens: 1200,
    instructions: [
      "Deduplicate and canonicalize skill names while preserving evidence-backed content.",
      "Do not introduce skills that are not supported by the provided current content or analysis.",
    ],
  },
  projects: {
    formatName: "CVBuilderProjectsSuggestion",
    maxOutputTokens: 1800,
    instructions: [
      "Improve each project entry independently.",
      "Strengthen features and technology phrasing without changing project identity.",
      "Low-risk placeholders like [Add demo URL] are allowed in narrative fields when evidence is missing.",
      "Never invent project names, dates, or URLs.",
    ],
  },
  certifications: {
    formatName: "CVBuilderCertificationsSuggestion",
    maxOutputTokens: 1000,
    instructions: [
      "Normalize issuer, date, and verification formatting.",
      "Never invent credentials, issuers, dates, IDs, or verification URLs.",
    ],
  },
  languages: {
    formatName: "CVBuilderLanguagesSuggestion",
    maxOutputTokens: 800,
    instructions: [
      "Normalize proficiency wording and preserve factual language data.",
      "Never invent languages, fluency, or certifications.",
    ],
  },
  achievements: {
    formatName: "CVBuilderAchievementsSuggestion",
    maxOutputTokens: 1200,
    instructions: [
      "Improve each achievement description to emphasize impact and credibility.",
      "Low-risk placeholders like [Add measurable impact] are allowed only in narrative description fields.",
      "Never invent award titles, issuers, or dates.",
    ],
  },
  publications: {
    formatName: "CVBuilderPublicationsSuggestion",
    maxOutputTokens: 1200,
    instructions: [
      "Normalize publication formatting and author or venue presentation.",
      "Never invent publication facts such as titles, venues, dates, authors, URLs, or DOIs.",
    ],
  },
  volunteer: {
    formatName: "CVBuilderVolunteerSuggestion",
    maxOutputTokens: 1400,
    instructions: [
      "Improve volunteer descriptions using evidence-backed impact language.",
      "Never invent organizations, roles, or dates.",
    ],
  },
  references: {
    formatName: "CVBuilderReferencesSuggestion",
    maxOutputTokens: 900,
    instructions: [
      "Clean and normalize existing reference formatting only.",
      "Never invent references, contact details, companies, or relationships.",
    ],
  },
  additional: {
    formatName: "CVBuilderAdditionalSuggestion",
    maxOutputTokens: 1400,
    instructions: [
      "Improve the framing and structure of additional sections while preserving facts.",
      "Low-risk placeholders are allowed only in narrative summaries, not factual identities or dates.",
    ],
  },
};

function isBuilderSectionId(value: string): value is CvBuilderSectionId {
  return (CV_BUILDER_SECTION_IDS as readonly string[]).includes(value);
}

function buildSystemPrompt(sectionId: CvBuilderSectionId) {
  const config = SECTION_PROMPTS[sectionId];

  return [
    "You improve one CV builder section at a time.",
    "Return only structured output for the schema. Do not emit markdown or commentary.",
    "For every input atom, preserve the same targetId in the output.",
    "Improve the original content instead of replacing it with unrelated rewrites.",
    "Infer only from current content, analysis evidence, recommendations, and ATS flags.",
    "Clearly flagged placeholders are allowed only for low-risk narrative gaps.",
    "Never fabricate high-risk facts such as employers, dates, institutions, certifications, references, contact details, publication metadata, or URLs.",
    "If a fact is uncertain, keep the original value.",
    ...config.instructions,
  ].join("\n");
}

function buildUserPrompt(
  sectionId: CvBuilderSectionId,
  targetRole: string | null,
  targetFocus: string | null,
  sections: z.infer<typeof BuilderSuggestionRequestSchema>["sections"],
) {
  return JSON.stringify(
    {
      section: sectionId,
      targetRole,
      targetFocus,
      sections,
    },
    null,
    2,
  );
}

function buildSuggestionResponse(
  sectionId: CvBuilderSectionId,
  sections: z.infer<typeof BuilderSuggestionRequestSchema>["sections"],
  parsedTargets:
    | Array<{
        targetId: string;
        suggestion: unknown;
        provenance: "preserved" | "improved" | "inferred" | "placeholder";
        notes: string[];
      }>
    | null,
) {
  const parsedTargetMap = new Map(
    (parsedTargets ?? []).map((target) => [target.targetId, target]),
  );

  return {
    sectionId,
    appliedTargets: sections.map((section) => {
      const parsedTarget = parsedTargetMap.get(section.targetId);

      return {
        targetId: section.targetId,
        label: section.label,
        suggestion: parsedTarget?.suggestion ?? section.current,
        provenance: parsedTarget?.provenance ?? "preserved",
        notes: parsedTarget?.notes.length && parsedTarget.notes[0] ? parsedTarget.notes : [],
        inputChecksum: createBuilderInputChecksum(section.current),
      };
    }),
    runId: crypto.randomUUID(),
    generatedAt: new Date().toISOString(),
  };
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ section: string }> },
) {
  const { section } = await context.params;
  if (!isBuilderSectionId(section)) {
    return NextResponse.json({ error: "Unknown builder section." }, { status: 404 });
  }

  const authSession = await getServerSession();
  if (!authSession?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const parsed = BuilderSuggestionRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request body." },
      { status: 400 },
    );
  }

  const userRecord = await prisma.user.findUnique({
    where: { id: authSession.user.id },
    select: { activeOrganizationId: true, status: true },
  });
  if (!userRecord?.activeOrganizationId) {
    return NextResponse.json(
      { error: "Organization not found." },
      { status: 400 },
    );
  }
  if (userRecord.status === UserStatus.DECOMMISSIONED) {
    return NextResponse.json({ error: "DECOMMISSIONED" }, { status: 403 });
  }

  const builderContext = await getBuilderSuggestionContext(
    parsed.data.sessionId,
    authSession.user.id,
  );
  if (!builderContext) {
    return NextResponse.json(
      { error: "Completed CV analysis session not found." },
      { status: 404 },
    );
  }

  try {
    await consumeFractionalCredits({
      userId: authSession.user.id,
      organizationId: userRecord.activeOrganizationId,
      feature: "cv_builder_suggestion",
      unitsTenths: 1,
      description: `CV builder ${section} suggestion`,
      metadata: {
        sessionId: parsed.data.sessionId,
        section,
      },
    });
  } catch (error) {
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
        { error: "INSUFFICIENT_CREDITS" },
        { status: 402 },
      );
    }
    return NextResponse.json(
      { error: "Unable to consume credits." },
      { status: 500 },
    );
  }

  const openai = getOpenAIClient();
  if (!openai) {
    return NextResponse.json(
      { error: "OpenAI API key not configured." },
      { status: 500 },
    );
  }

  const sectionConfig = SECTION_PROMPTS[section];
  const modelOutputSchema = getBuilderModelOutputSchema(section);

  try {
    const finalResponse = await withStreamingLLMSpan(
      {
        system: "openai",
        model: BUILDER_SUGGEST_MODEL,
        operation: "chat",
        tenantId: userRecord.activeOrganizationId,
        userId: authSession.user.id,
        promptTemplate: `cv.builder.suggest.${section}`,
        maxTokens: sectionConfig.maxOutputTokens,
        sourceModule: SOURCE_MODULES.CV_BUILDER_SUGGEST,
        sourceType: "cv_analysis_session",
        sourceId: parsed.data.sessionId,
      },
      async (span) => {
        const responseStream = openai.responses.stream({
          model: BUILDER_SUGGEST_MODEL,
          max_output_tokens: sectionConfig.maxOutputTokens,
          store: false,
          reasoning: {
            effort: "minimal",
          },
          text: {
            verbosity: "low",
            format: zodTextFormat(modelOutputSchema, sectionConfig.formatName),
          },
          input: [
            toInputMessage("system", buildSystemPrompt(section)),
            toInputMessage(
              "user",
              buildUserPrompt(
                section,
                builderContext.targetRole,
                builderContext.targetFocus,
                parsed.data.sections,
              ),
            ),
          ],
        });

        let streamError: string | null = null;
        for await (const event of responseStream) {
          if (event.type === "error") {
            streamError =
              (event as { error?: { message?: string } }).error?.message ??
              `${BUILDER_SECTION_LABELS[section]} suggestion failed.`;
          }
        }

        if (streamError) {
          throw new Error(streamError);
        }

        const final = await responseStream.finalResponse();
        span.setUsage({
          inputTokens: final.usage?.input_tokens,
          outputTokens: final.usage?.output_tokens,
          finishReason: final.incomplete_details?.reason ?? final.status,
          model: final.model,
        });
        return final;
      },
    );

    const structured = modelOutputSchema.safeParse(finalResponse.output_parsed);

    if (!structured.success) {
      return NextResponse.json(
        { error: "Failed to parse the structured suggestion response." },
        { status: 500 },
      );
    }

    return NextResponse.json(
      buildSuggestionResponse(
        section,
        parsed.data.sections,
        structured.data.appliedTargets,
      ),
    );
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : `${BUILDER_SECTION_LABELS[section]} suggestion failed.`,
      },
      { status: 500 },
    );
  }
}
