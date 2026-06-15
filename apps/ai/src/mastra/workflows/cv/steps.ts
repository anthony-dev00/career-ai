import { init } from "@mastra/inngest";
import { z } from "zod";
import { Prisma, prisma } from "@thorneai/db";

import { inngest } from "../../inngest";
import { consumeCredits } from "../../lib/credits/billing";
import {
  cvWithPdfTextSchema,
  cvWorkflowInputSchema,
  cvModelSchema,
  type CvModel,
  type CvWithExtractedData,
} from "@thorneai/types/cv/schemas";
import { SECTION_EXTRACTION_SYSTEM_PROMPT } from "./prompts";
import {
  writeCvProgress,
  writeCvSectionComplete,
  writeCvFinalResult,
  writeCvError,
} from "./streaming";
import { fetchPdfText } from "./pdf";
import { cvSectionExtractorAgent } from "../../agents/cv";
import { normalizeAnalysisSection } from "./normalize";
import { analyzeSection } from "./analyze";
import { cvWorkflowLogger } from "../../logger";

const { createStep } = init(inngest);

// ---------------------------------------------------------------------------
// Shared schemas
// ---------------------------------------------------------------------------

export const cvWithExtractedDataSchema = cvWorkflowInputSchema.extend({
  cvData: z.record(z.unknown()),
  availableSections: z.array(z.string()),
});

const sectionResultSchema = z.object({
  section: z.string(),
  result: z.unknown().nullable(),
  error: z.string().optional(),
}).nullable();

// ---------------------------------------------------------------------------
// Step 1: Fetch PDF from R2 and extract raw text
// ---------------------------------------------------------------------------

// zod cross-version: @thorneai/types schemas are zod 4 ZodObjects; this app
// resolves zod 3 from @mastra/inngest. Structurally compatible at runtime,
// but the generics don't unify. Cast at the boundary; inputData inference
// still works through the schema's _output type.
export const fetchAndExtractPdfStep = createStep({
  id: "fetch-pdf",
  retries: 3,
  inputSchema: cvWorkflowInputSchema as unknown as z.ZodTypeAny,
  outputSchema: cvWithPdfTextSchema as unknown as z.ZodTypeAny,
  execute: async ({ inputData, writer }) => {
    try {
      await writeCvProgress(writer, "extracting_pdf", 10, "Reading file...");

      const pdfText = await fetchPdfText(inputData.fileKey, inputData.sessionId);
      await writeCvProgress(writer, "extracting_pdf", 20, "PDF text extraction completed");

      return { ...inputData, pdfText };
    } catch (err: unknown) {
      cvWorkflowLogger.error("fetch-pdf error", { err });
      await writeCvError(writer, err instanceof Error ? err.message : String(err));
      throw err;
    }
  },
});

// ---------------------------------------------------------------------------
// Step 2: Parse CV sections from raw text
// ---------------------------------------------------------------------------

export const extractSectionsStep = createStep({
  id: "extract-sections",
  retries: 2,
  inputSchema: cvWithPdfTextSchema as unknown as z.ZodTypeAny,
  outputSchema: cvWithExtractedDataSchema as unknown as z.ZodTypeAny,
  execute: async ({ inputData, writer }) => {
    try {
      await writeCvProgress(writer, "extracting_sections", 30, "Finding sections...");

      const extractResult = await cvSectionExtractorAgent.generate(
        [
          { role: "system", content: SECTION_EXTRACTION_SYSTEM_PROMPT },
          { role: "user", content: `Parse this CV text and return structured data:\n\n${inputData.pdfText}` },
        ],
        { structuredOutput: { schema: cvModelSchema as never, instructions: "Return only valid JSON that matches the schema exactly." } } as never,
      );
      if (extractResult.error || !extractResult.object) {
        throw extractResult.error ?? new Error("CV section extraction failed.");
      }
      const rawCvData = cvModelSchema.parse(extractResult.object) as Record<string, unknown>;

      // professional_summary: string → { summary_text, key_highlights }
      const professionalSummary = rawCvData.professional_summary;
      const normalizedSummary =
        typeof professionalSummary === "string"
          ? { summary_text: professionalSummary, key_highlights: [] }
          : professionalSummary;

      // certifications: string[] → certificationSchema[]
      const rawCerts = Array.isArray(rawCvData.certifications) ? rawCvData.certifications : [];
      const normalizedCerts = rawCerts.map((c: unknown) =>
        typeof c === "string" ? { name: c } : c,
      );

      // work_experience: normalize alternative field names
      const rawExp = Array.isArray(rawCvData.work_experience) ? rawCvData.work_experience : [];
      const normalizedExp = rawExp.map((e: unknown) => {
        if (typeof e !== "object" || e === null) return e;
        const entry = e as Record<string, unknown>;
        return {
          ...entry,
          title: entry.title ?? entry.job_title ?? null,
          start_date: entry.start_date ?? (typeof entry.dates === "string" ? entry.dates : null) ?? null,
          responsibilities: Array.isArray(entry.responsibilities) ? entry.responsibilities : [],
          technologies: Array.isArray(entry.technologies) ? entry.technologies : [],
        };
      });

      // achievements: string[] → achievementSchema[]
      const rawAchievements = Array.isArray(rawCvData.achievements) ? rawCvData.achievements : [];
      const normalizedAchievements = rawAchievements.map((a: unknown) =>
        typeof a === "string" ? { title: a } : a,
      );

      // skills: handle alternate key shapes from OpenAI
      const rawSkills = rawCvData.skills as Record<string, unknown> | undefined;
      const technicalSkills = (rawCvData.technical_skills ??
        rawSkills?.software_skills) as CvModel["technical_skills"] | undefined;
      const softSkills = (rawCvData.soft_skills ??
        (rawSkills?.personal_skills
          ? { other_soft_skills: rawSkills.personal_skills as string[] }
          : undefined)) as CvModel["soft_skills"] | undefined;

      // contact_information: handle alternate key names
      const rawContact = (
        rawCvData.contact_information ??
        rawCvData.contact ??
        rawCvData.personal_info ??
        rawCvData.personal_information
      ) as CvModel["contact_information"] | undefined;

      const cvData: CvModel = {
        ...rawCvData,
        contact_information: rawContact ?? null,
        professional_summary: normalizedSummary as CvModel["professional_summary"],
        technical_skills: technicalSkills ?? null,
        soft_skills: softSkills ?? null,
        work_experience: normalizedExp as CvModel["work_experience"],
        education: (Array.isArray(rawCvData.education) ? rawCvData.education : []) as CvModel["education"],
        projects: (Array.isArray(rawCvData.projects) ? rawCvData.projects : []) as CvModel["projects"],
        certifications: normalizedCerts as CvModel["certifications"],
        languages: (Array.isArray(rawCvData.languages) ? rawCvData.languages : []) as CvModel["languages"],
        achievements: normalizedAchievements as CvModel["achievements"],
        publications: (Array.isArray(rawCvData.publications) ? rawCvData.publications : []) as CvModel["publications"],
        volunteer_experience: (Array.isArray(rawCvData.volunteer_experience) ? rawCvData.volunteer_experience : []) as CvModel["volunteer_experience"],
        references: (Array.isArray(rawCvData.references) ? rawCvData.references : []) as CvModel["references"],
        additional_sections: (Array.isArray(rawCvData.additional_sections) ? rawCvData.additional_sections : []) as CvModel["additional_sections"],
      };

      const parsedCvData = cvModelSchema.safeParse(cvData);
      if (!parsedCvData.success) {
        throw new Error(
          `Normalized CV data failed validation: ${JSON.stringify(parsedCvData.error.flatten())}`,
        );
      }

      const validatedCvData = parsedCvData.data;

      const availableSections: string[] = [];
      if (validatedCvData.contact_information) availableSections.push("contact");
      if (validatedCvData.professional_summary) availableSections.push("summary");
      if ((validatedCvData.work_experience ?? []).length > 0) availableSections.push("experience");
      if ((validatedCvData.education ?? []).length > 0) availableSections.push("education");
      if (validatedCvData.technical_skills || validatedCvData.soft_skills) availableSections.push("skills");
      if ((validatedCvData.projects ?? []).length > 0) availableSections.push("projects");
      if ((validatedCvData.certifications ?? []).length > 0) availableSections.push("certifications");
      if ((validatedCvData.achievements ?? []).length > 0) availableSections.push("achievements");
      if ((validatedCvData.languages ?? []).length > 0) availableSections.push("languages");
      if ((validatedCvData.publications ?? []).length > 0) availableSections.push("publications");
      if ((validatedCvData.volunteer_experience ?? []).length > 0) availableSections.push("volunteer");
      if ((validatedCvData.references ?? []).length > 0) availableSections.push("references");

      await writeCvProgress(
        writer,
        "extracting_sections",
        40,
        "CV sections extracted successfully",
        { cv_data: validatedCvData as unknown as Record<string, unknown> },
      );

      const { pdfText: _pdfText, ...inputWithoutPdfText } = inputData;
      return { ...inputWithoutPdfText, cvData: validatedCvData, availableSections };
    } catch (err: unknown) {
      cvWorkflowLogger.error("extract-sections error", { err });
      await writeCvError(writer, err instanceof Error ? err.message : String(err));
      throw err;
    }
  },
});

// ---------------------------------------------------------------------------
// Steps 3a–3l: One Inngest step per CV section (parallel fan-out)
// Each step checks availableSections and returns null if the section is absent.
// ---------------------------------------------------------------------------

function makeSectionStep(sectionName: string) {
  return createStep({
    id: `analyze-${sectionName}`,
    retries: 2,
    inputSchema: cvWithExtractedDataSchema as unknown as z.ZodTypeAny,
    outputSchema: sectionResultSchema as unknown as z.ZodTypeAny,
    execute: async ({ inputData, writer }) => {
      const { availableSections } = inputData;
      const sectionIndex = availableSections.indexOf(sectionName);

      if (sectionIndex === -1) {
        return null;
      }

      const total = availableSections.length;

      const { result, error } = await analyzeSection(
        sectionName as Parameters<typeof analyzeSection>[0],
        inputData.cvData as unknown as CvModel,
        inputData as unknown as CvWithExtractedData,
      );

      const normalized = error ? null : normalizeAnalysisSection(result);

      await writeCvSectionComplete(writer, {
        completedSection: sectionName,
        completedSections: [sectionName],
        totalSections: total,
        completedCount: sectionIndex + 1,
        failedSections: error ? [sectionName] : [],
        progress: 0, // frontend derives progress from completion count — this value is ignored
        message: `${sectionIndex + 1} of ${total} sections analysed`,
        result: normalized ? { [sectionName]: normalized } : undefined,
      }).catch(() => undefined);

      return { section: sectionName, result: normalized, error };
    },
  });
}

export const analyzeContactStep = makeSectionStep("contact");
export const analyzeSummaryStep = makeSectionStep("summary");
export const analyzeExperienceStep = makeSectionStep("experience");
export const analyzeEducationStep = makeSectionStep("education");
export const analyzeSkillsStep = makeSectionStep("skills");
export const analyzeProjectsStep = makeSectionStep("projects");
export const analyzeCertificationsStep = makeSectionStep("certifications");
export const analyzeAchievementsStep = makeSectionStep("achievements");
export const analyzeLanguagesStep = makeSectionStep("languages");
export const analyzePublicationsStep = makeSectionStep("publications");
export const analyzeVolunteerStep = makeSectionStep("volunteer");
export const analyzeReferencesStep = makeSectionStep("references");

// ---------------------------------------------------------------------------
// Step 4: Aggregate parallel results, compute score, persist to DB
// ---------------------------------------------------------------------------

export const aggregateAndPersistStep = createStep({
  id: "aggregate-and-persist",
  retries: 3,
  inputSchema: z.object({
    "analyze-contact": sectionResultSchema,
    "analyze-summary": sectionResultSchema,
    "analyze-experience": sectionResultSchema,
    "analyze-education": sectionResultSchema,
    "analyze-skills": sectionResultSchema,
    "analyze-projects": sectionResultSchema,
    "analyze-certifications": sectionResultSchema,
    "analyze-achievements": sectionResultSchema,
    "analyze-languages": sectionResultSchema,
    "analyze-publications": sectionResultSchema,
    "analyze-volunteer": sectionResultSchema,
    "analyze-references": sectionResultSchema,
  }),
  outputSchema: z.object({ sessionId: z.string(), overallScore: z.number() }),
  execute: async ({ inputData, getInitData, getStepResult, writer }) => {
    // Workflow-level context from the original trigger input
    const initData = cvWorkflowInputSchema.parse(getInitData());
    const { sessionId, userId, organizationId, targetRole, targetFocus, atsOptimization, simpleReadingMode } = initData;

    // Retrieve cvData and availableSections from extractSectionsStep output
    const extractResult = cvWithExtractedDataSchema.parse(getStepResult("extract-sections"));
    const cvData = extractResult.cvData as Record<string, unknown>;
    const { availableSections } = extractResult;

    const sectionKeys = [
      "analyze-contact",
      "analyze-summary",
      "analyze-experience",
      "analyze-education",
      "analyze-skills",
      "analyze-projects",
      "analyze-certifications",
      "analyze-achievements",
      "analyze-languages",
      "analyze-publications",
      "analyze-volunteer",
      "analyze-references",
    ] as const;

    const completedSections: string[] = [];
    const failedSections: string[] = [];
    const bundle: Record<string, unknown> = { metadata: {} };

    for (const key of sectionKeys) {
      const res = inputData[key];
      const sectionName = key.replace("analyze-", "");
      if (res === null) continue; // section was absent — skipped
      if (res.error) {
        failedSections.push(sectionName);
        cvWorkflowLogger.warn("section failed", { section: sectionName, error: res.error });
      } else {
        bundle[sectionName] = res.result;
        completedSections.push(sectionName);
      }
    }

    (bundle.metadata as Record<string, unknown>).completed_sections = completedSections;
    (bundle.metadata as Record<string, unknown>).failed_sections = failedSections;

    await writeCvProgress(writer, "aggregating_results", 92, "Computing overall score...");

    const bullets: string[] = [];
    const expEntries = Array.isArray(cvData.work_experience)
      ? (cvData.work_experience as Array<Record<string, unknown>>)
      : [];
    for (const exp of expEntries) {
      const resps = Array.isArray(exp.responsibilities) ? exp.responsibilities : [];
      for (const r of resps) {
        if (typeof r === "string" && r.trim()) bullets.push(r.trim());
      }
    }

    const total = bullets.length;
    const quantified = bullets.filter((b) => /\d/.test(b)).length;
    const impactTerms = [
      "increased", "reduced", "improved", "cut", "saved", "grew", "boosted",
      "accelerated", "optimized", "delivered",
    ];
    const impactHits = bullets.filter(
      (b) => /\d/.test(b) || impactTerms.some((t) => b.toLowerCase().includes(t)),
    ).length;
    const verbStarts = bullets.map((b) => b.split(/\s+/)[0]?.toLowerCase() ?? "").filter(Boolean);
    const uniqueVerbs = new Set(verbStarts).size;
    const actionVerbDiversity = verbStarts.length > 0 ? uniqueVerbs / verbStarts.length : null;
    const redundant = total > 0 ? total - new Set(bullets.map((b) => b.toLowerCase())).size : 0;

    const quantifiedRatio = total > 0 ? quantified / total : null;
    const impactDensity = total > 0 ? impactHits / total : null;
    const redundantCount = total > 0 ? redundant : null;

    let bulletScore = 70.0;
    if (quantifiedRatio !== null) bulletScore += (quantifiedRatio - 0.3) * 40;
    if (impactDensity !== null) bulletScore += (impactDensity - 0.3) * 30;
    if (actionVerbDiversity !== null) bulletScore += (actionVerbDiversity - 0.5) * 20;
    if (redundantCount) bulletScore -= Math.min(redundantCount, 5) * 2;
    bulletScore = Math.max(0, Math.min(100, bulletScore));

    const hasTargetRole = Boolean(targetRole);
    let roleAlignmentScore: number | null = null;

    if (hasTargetRole) {
      const summaryBundle = (typeof bundle.summary === "object" && bundle.summary !== null)
        ? bundle.summary as Record<string, unknown> : {};
      const expBundle = (typeof bundle.experience === "object" && bundle.experience !== null)
        ? bundle.experience as Record<string, unknown> : {};
      const skillsBundle = (typeof bundle.skills === "object" && bundle.skills !== null)
        ? bundle.skills as Record<string, unknown> : {};

      const keywordAlignment = typeof summaryBundle.keyword_alignment === "number"
        ? summaryBundle.keyword_alignment : null;
      const roleTargetAlignment = typeof summaryBundle.role_target_alignment === "number"
        ? summaryBundle.role_target_alignment : null;
      const expAlignment = (typeof expBundle.alignment === "object" && expBundle.alignment !== null)
        ? expBundle.alignment as Record<string, unknown> : {};
      const expRoleAlignment = typeof expAlignment.target_role_alignment === "number"
        ? expAlignment.target_role_alignment : null;

      const missingEssentials = Array.isArray(skillsBundle.missing_essentials)
        ? skillsBundle.missing_essentials.length : 0;
      const missingPenalty = Math.min(missingEssentials * 8, 40);

      const roleSignals = [keywordAlignment, roleTargetAlignment, expRoleAlignment].filter(
        (v): v is number => v !== null,
      );
      if (roleSignals.length > 0) {
        const avgRoleSignal = roleSignals.reduce((a, b) => a + b, 0) / roleSignals.length;
        roleAlignmentScore = Math.max(0, Math.min(100, avgRoleSignal * 100 - missingPenalty));
      } else {
        roleAlignmentScore = Math.max(0, 50 - missingPenalty);
      }
    }

    let overallScore: number;
    if (roleAlignmentScore !== null) {
      overallScore = bulletScore * 0.5 + roleAlignmentScore * 0.5;
    } else {
      overallScore = bulletScore;
    }
    overallScore = Math.round(Math.max(0, Math.min(100, overallScore)) * 10) / 10;

    const prevOverall = (typeof bundle.overall === "object" && bundle.overall !== null)
      ? bundle.overall as Record<string, unknown> : {};

    const overall: Record<string, unknown> = {
      ...prevOverall,
      score: overallScore,
      bullet_quality_score: Math.round(bulletScore * 10) / 10,
      role_alignment_score: roleAlignmentScore !== null ? Math.round(roleAlignmentScore * 10) / 10 : null,
      readability_grade: null,
      impact_density: impactDensity,
      quantified_bullets_ratio: quantifiedRatio,
      action_verb_diversity: actionVerbDiversity,
      redundant_bullets_count: redundantCount,
    };

    const prevMeta = (typeof bundle.metadata === "object" && bundle.metadata !== null)
      ? bundle.metadata as Record<string, unknown> : {};

    const metadata: Record<string, unknown> = {
      ...prevMeta,
      analyzed_sections: completedSections,
      available_sections: availableSections,
      target_role: targetRole ?? null,
      target_focus: targetFocus ?? null,
      ats_optimization: atsOptimization ?? null,
      simple_reading_mode: simpleReadingMode ?? null,
    };

    await writeCvProgress(writer, "aggregating_results", 95, "Persisting results...");

    const { cv_data: _cvData, ...sectionsBundle } = { ...bundle, overall, metadata } as Record<string, unknown> & { cv_data?: unknown };

    const analysisBundle: Record<string, unknown> = {
      cv_data: cvData,
      analysis: sectionsBundle,
      progress: { stage: "completed", percent: 100 },
    };

    try {
      await prisma.$transaction(async (tx) => {
        await tx.cVAnalysisData.upsert({
          where: { sessionId },
          create: {
            sessionId,
            analysisData: analysisBundle as Prisma.InputJsonValue,
            overallScore,
            progressStage: "completed",
            progressPercent: 100,
          },
          update: {
            analysisData: analysisBundle as Prisma.InputJsonValue,
            overallScore,
            progressStage: "completed",
            progressPercent: 100,
          },
        });
        await tx.cVAnalysisSession.update({
          where: { id: sessionId },
          data: { status: "completed", completedAt: new Date() },
        });
      });
    } catch (dbErr) {
      cvWorkflowLogger.error("DB persist failed", { err: dbErr });
      throw dbErr;
    }

    try {
      const existingDebit = await prisma.creditTransaction.findFirst({
        where: {
          type: "DEBIT",
          feature: "cv_analysis",
          metadata: {
            path: ["session_id"],
            equals: sessionId as unknown as Prisma.InputJsonValue,
          },
        },
        select: { id: true },
      });

      if (!existingDebit) {
        await consumeCredits({
          userId,
          organizationId: organizationId ?? null,
          feature: "cv_analysis",
          description: "CV analysis completed",
          metadata: { session_id: sessionId },
          allowWhenOverdrawn: true,
        });
      }
    } catch (billingErr) {
      cvWorkflowLogger.error("billing deduction failed (non-fatal)", { err: billingErr });
    }

    return { sessionId, overallScore };
  },
});

// ---------------------------------------------------------------------------
// Step 5: Emit final_result stream event
// ---------------------------------------------------------------------------

export const persistResultStep = createStep({
  id: "persist-result",
  retries: 2,
  inputSchema: z.object({ sessionId: z.string(), overallScore: z.number() }),
  outputSchema: z.object({ sessionId: z.string(), overallScore: z.number() }),
  execute: async ({ inputData, writer }) => {
    const { sessionId, overallScore } = inputData;

    await writeCvFinalResult(
      writer,
      { session_id: sessionId, overall_score: overallScore },
      "CV analysis completed successfully",
    );

    return { sessionId, overallScore };
  },
});
