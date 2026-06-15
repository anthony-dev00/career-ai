import {
  CV_BUILDER_SECTION_IDS,
  type CvAdditionalSection,
  type CvBuilderSectionAtomInput,
  type CvBuilderSectionCurrentValueMap,
  type CvBuilderSectionId,
  type CvBuilderSectionSnapshotValueMap,
  type CvBuilderSkillCategoryId,
  type CvBuilderSkillCategoryValue,
  type CvBuilderSkillsSnapshot,
  type CvBuilderSuggestionProvenance,
  type CvBuilderSuggestionRequestEnvelope,
  type CvBuilderSuggestionResponseEnvelope,
  type CvBuilderSuggestionResultAtom,
  type CvCertification,
  type CvContactInformation,
  type CvEducation,
  type CvProfessionalSummary,
  type CvProject,
  type CvReference,
  type CvVolunteerExperience,
  type CvWorkExperience,
  type NormalizedCvDocument,
} from "@thorneai/types/cv";
import { z } from "zod";
import {
  AdditionalSectionSchema,
  AchievementSchema,
  CertificationSchema,
  ContactInformationSchema,
  EducationSchema,
  LanguageSchema,
  ProfessionalSummarySchema,
  ProjectSchema,
  PublicationSchema,
  ReferenceSchema,
  VolunteerExperienceSchema,
  WorkExperienceSchema,
  type AdditionalSectionsAnalysis,
  type AchievementsAnalysis,
  type CertificationsAnalysis,
  type ContactAnalysis,
  type EducationAnalysis,
  type ExperienceAnalysis,
  type LanguagesAnalysis,
  type PartialCVAnalysisResponse,
  type ProjectsAnalysis,
  type PublicationsAnalysis,
  type ReferencesAnalysis,
  type SkillsAnalysis,
  type SummaryAnalysis,
  type VolunteerAnalysis,
} from "@/types/cv";

const TECHNICAL_SKILL_CATEGORIES = [
  "programming_languages",
  "frameworks",
  "databases",
  "tools",
  "cloud_platforms",
  "operating_systems",
  "other_technical",
] as const;

const SOFT_SKILL_CATEGORIES = [
  "leadership",
  "communication",
  "problem_solving",
  "teamwork",
  "other_soft_skills",
] as const;

export const BUILDER_SECTION_LABELS: Record<CvBuilderSectionId, string> = {
  contact: "Contact",
  summary: "Summary",
  experience: "Experience",
  education: "Education",
  skills: "Skills",
  projects: "Projects",
  certifications: "Certifications",
  languages: "Languages",
  achievements: "Achievements",
  publications: "Publications",
  volunteer: "Volunteer",
  references: "References",
  additional: "Additional",
};

const SuggestionProvenanceSchema = z.enum([
  "preserved",
  "improved",
  "inferred",
  "placeholder",
] satisfies [CvBuilderSuggestionProvenance, ...CvBuilderSuggestionProvenance[]]);

export const SkillCategoryValueSchema = z.object({
  category: z.enum(
    [...TECHNICAL_SKILL_CATEGORIES, ...SOFT_SKILL_CATEGORIES] as [
      CvBuilderSkillCategoryId,
      ...CvBuilderSkillCategoryId[],
    ],
  ),
  group: z.enum(["technical", "soft"]),
  values: z.array(z.string()),
});

export const BuilderSuggestionAtomInputSchema = z.object({
  targetId: z.string().trim().min(1, "targetId is required"),
  label: z.string().trim().min(1, "label is required"),
  current: z.unknown(),
  analysis: z.unknown().nullable(),
  recommendations: z.array(z.string()).default([]),
  atsFlags: z.array(z.string()).default([]),
});

export const BuilderSuggestionRequestSchema = z.object({
  sessionId: z.string().trim().min(1, "sessionId is required"),
  sections: z.array(BuilderSuggestionAtomInputSchema).min(1, "sections are required"),
});

function createSuggestionResultSchema<TSuggestion extends z.ZodTypeAny>(
  suggestionSchema: TSuggestion,
) {
  return z.object({
    targetId: z.string().trim().min(1),
    label: z.string().trim().min(1).default(""),
    suggestion: suggestionSchema,
    provenance: SuggestionProvenanceSchema.default("improved"),
    notes: z.array(z.string()).default([]),
    inputChecksum: z.string().trim().min(1).default(""),
  });
}

function createModelOutputSchema<TSuggestion extends z.ZodTypeAny>(
  suggestionSchema: TSuggestion,
) {
  return z.object({
    appliedTargets: z.array(
      z.object({
        targetId: z.string().trim().min(1),
        suggestion: suggestionSchema,
        provenance: SuggestionProvenanceSchema.default("improved"),
        notes: z.array(z.string()).default([]),
      }),
    ),
  });
}

export function getSectionSuggestionValueSchema(sectionId: CvBuilderSectionId) {
  switch (sectionId) {
    case "contact":
      return ContactInformationSchema;
    case "summary":
      return ProfessionalSummarySchema;
    case "experience":
      return WorkExperienceSchema;
    case "education":
      return EducationSchema;
    case "skills":
      return SkillCategoryValueSchema;
    case "projects":
      return ProjectSchema;
    case "certifications":
      return CertificationSchema;
    case "languages":
      return LanguageSchema;
    case "achievements":
      return AchievementSchema;
    case "publications":
      return PublicationSchema;
    case "volunteer":
      return VolunteerExperienceSchema;
    case "references":
      return ReferenceSchema;
    case "additional":
      return AdditionalSectionSchema;
    default: {
      const unreachable: never = sectionId;
      return unreachable;
    }
  }
}

export function getBuilderModelOutputSchema(sectionId: CvBuilderSectionId) {
  return createModelOutputSchema(getSectionSuggestionValueSchema(sectionId));
}

export function getBuilderSuggestionResponseSchema(sectionId: CvBuilderSectionId) {
  return z.object({
    sectionId: z.literal(sectionId),
    appliedTargets: z.array(
      createSuggestionResultSchema(getSectionSuggestionValueSchema(sectionId)),
    ),
    runId: z.string().trim().min(1),
    generatedAt: z.string().trim().min(1),
  });
}

export function cloneBuilderValue<T>(value: T): T {
  if (typeof structuredClone === "function") {
    return structuredClone(value);
  }
  return JSON.parse(JSON.stringify(value)) as T;
}

function stableSerialize(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableSerialize(entry)).join(",")}]`;
  }
  if (value && typeof value === "object") {
    return `{${Object.entries(value as Record<string, unknown>)
      .sort(([left], [right]) => left.localeCompare(right))
      .map(
        ([key, entryValue]) =>
          `${JSON.stringify(key)}:${stableSerialize(entryValue)}`,
      )
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

export function createBuilderInputChecksum(value: unknown): string {
  const serialized = stableSerialize(value);
  let hash = 2166136261;
  for (let index = 0; index < serialized.length; index += 1) {
    hash ^= serialized.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return `ck_${(hash >>> 0).toString(16).padStart(8, "0")}`;
}

function buildRecommendations(
  recommendations: Array<{ action?: string | null; title?: string | null }> | null | undefined,
) {
  return (recommendations ?? [])
    .map((recommendation) => recommendation.action ?? recommendation.title ?? "")
    .map((value) => value.trim())
    .filter(Boolean);
}

function buildLabel(...parts: Array<string | null | undefined>) {
  const compact = parts.map((part) => part?.trim()).filter(Boolean);
  return compact.length > 0 ? compact.join(" - ") : "Untitled";
}

function buildSkillAtom(
  group: "technical" | "soft",
  category: CvBuilderSkillCategoryId,
  values: string[],
  analysis: unknown,
  recommendations: string[],
  atsFlags: string[],
): CvBuilderSectionAtomInput<CvBuilderSkillCategoryValue, unknown> {
  return {
    targetId: `skills:${group}:${category}`,
    label: buildLabel(BUILDER_SECTION_LABELS.skills, category.replaceAll("_", " ")),
    current: {
      category,
      group,
      values: cloneBuilderValue(values),
    },
    analysis,
    recommendations,
    atsFlags,
  };
}

function getAnalysisBundle(analysisData: PartialCVAnalysisResponse | null | undefined) {
  return analysisData?.analysis ?? null;
}

type BuilderSectionRequestMap = {
  [K in CvBuilderSectionId]: CvBuilderSuggestionRequestEnvelope<
    CvBuilderSectionCurrentValueMap[K],
    unknown
  >;
};

function buildContactRequest(
  sessionId: string,
  doc: NormalizedCvDocument,
  analysis: ContactAnalysis | null | undefined,
): BuilderSectionRequestMap["contact"] {
  return {
    sessionId,
    sections: [
      {
        targetId: "contact:root",
        label: BUILDER_SECTION_LABELS.contact,
        current: cloneBuilderValue(doc.contact_information),
        analysis: analysis?.items ?? null,
        recommendations: buildRecommendations(analysis?.recommendations),
        atsFlags: analysis?.ats_flags ?? [],
      },
    ],
  };
}

function buildSummaryRequest(
  sessionId: string,
  doc: NormalizedCvDocument,
  analysis: SummaryAnalysis | null | undefined,
): BuilderSectionRequestMap["summary"] {
  return {
    sessionId,
    sections: [
      {
        targetId: "summary:root",
        label: BUILDER_SECTION_LABELS.summary,
        current: cloneBuilderValue(doc.professional_summary),
        analysis: analysis?.items ?? null,
        recommendations: buildRecommendations(analysis?.recommendations),
        atsFlags: analysis?.ats_flags ?? [],
      },
    ],
  };
}

function buildArraySectionRequest<TCurrent>(
  sessionId: string,
  sectionId: Exclude<CvBuilderSectionId, "contact" | "summary" | "skills">,
  entries: TCurrent[],
  entryLabel: (entry: TCurrent, index: number) => string,
  itemAnalysis: unknown[] | null | undefined,
  recommendations: string[],
  atsFlags: string[],
): CvBuilderSuggestionRequestEnvelope<TCurrent, unknown> {
  return {
    sessionId,
    sections: entries.map((entry, index) => ({
      targetId: `${sectionId}:${index}`,
      label: entryLabel(entry, index),
      current: cloneBuilderValue(entry),
      analysis: itemAnalysis?.[index] ?? null,
      recommendations,
      atsFlags,
    })),
  };
}

function buildExperienceRequest(
  sessionId: string,
  doc: NormalizedCvDocument,
  analysis: ExperienceAnalysis | null | undefined,
): BuilderSectionRequestMap["experience"] {
  return buildArraySectionRequest(
    sessionId,
    "experience",
    doc.work_experience,
    (entry, index) =>
      buildLabel(entry.title, entry.company, `Experience ${index + 1}`),
    analysis?.items ?? null,
    buildRecommendations(analysis?.recommendations),
    analysis?.ats_flags ?? [],
  );
}

function buildEducationRequest(
  sessionId: string,
  doc: NormalizedCvDocument,
  analysis: EducationAnalysis | null | undefined,
): BuilderSectionRequestMap["education"] {
  return buildArraySectionRequest(
    sessionId,
    "education",
    doc.education,
    (entry, index) =>
      buildLabel(entry.degree, entry.institution, `Education ${index + 1}`),
    analysis?.items ?? null,
    buildRecommendations(analysis?.recommendations),
    analysis?.ats_flags ?? [],
  );
}

function buildSkillsRequest(
  sessionId: string,
  doc: NormalizedCvDocument,
  analysis: SkillsAnalysis | null | undefined,
): BuilderSectionRequestMap["skills"] {
  const recommendations = buildRecommendations(analysis?.recommendations);
  const atsFlags = analysis?.ats_flags ?? [];
  const technicalItems = analysis?.items?.technical_skills ?? null;
  const softItems = analysis?.items?.soft_skills ?? null;

  return {
    sessionId,
    sections: [
      ...TECHNICAL_SKILL_CATEGORIES.map((category) =>
        buildSkillAtom(
          "technical",
          category,
          doc.technical_skills[category],
          technicalItems?.[category] ?? null,
          recommendations,
          atsFlags,
        ),
      ),
      ...SOFT_SKILL_CATEGORIES.map((category) =>
        buildSkillAtom(
          "soft",
          category,
          doc.soft_skills[category],
          softItems?.[category] ?? null,
          recommendations,
          atsFlags,
        ),
      ),
    ],
  };
}

function buildProjectsRequest(
  sessionId: string,
  doc: NormalizedCvDocument,
  analysis: ProjectsAnalysis | null | undefined,
): BuilderSectionRequestMap["projects"] {
  return buildArraySectionRequest(
    sessionId,
    "projects",
    doc.projects,
    (entry, index) => buildLabel(entry.name, entry.role, `Project ${index + 1}`),
    analysis?.items ?? null,
    buildRecommendations(analysis?.recommendations),
    analysis?.ats_flags ?? [],
  );
}

function buildCertificationsRequest(
  sessionId: string,
  doc: NormalizedCvDocument,
  analysis: CertificationsAnalysis | null | undefined,
): BuilderSectionRequestMap["certifications"] {
  return buildArraySectionRequest(
    sessionId,
    "certifications",
    doc.certifications,
    (entry, index) =>
      buildLabel(entry.name, entry.issuer, `Certification ${index + 1}`),
    analysis?.items ?? null,
    buildRecommendations(analysis?.recommendations),
    analysis?.ats_flags ?? [],
  );
}

function buildLanguagesRequest(
  sessionId: string,
  doc: NormalizedCvDocument,
  analysis: LanguagesAnalysis | null | undefined,
): BuilderSectionRequestMap["languages"] {
  return buildArraySectionRequest(
    sessionId,
    "languages",
    doc.languages,
    (entry, index) => buildLabel(entry.language, `Language ${index + 1}`),
    analysis?.items ?? null,
    buildRecommendations(analysis?.recommendations),
    analysis?.ats_flags ?? [],
  );
}

function buildAchievementsRequest(
  sessionId: string,
  doc: NormalizedCvDocument,
  analysis: AchievementsAnalysis | null | undefined,
): BuilderSectionRequestMap["achievements"] {
  return buildArraySectionRequest(
    sessionId,
    "achievements",
    doc.achievements,
    (entry, index) => buildLabel(entry.title, `Achievement ${index + 1}`),
    analysis?.items ?? null,
    buildRecommendations(analysis?.recommendations),
    analysis?.ats_flags ?? [],
  );
}

function buildPublicationsRequest(
  sessionId: string,
  doc: NormalizedCvDocument,
  analysis: PublicationsAnalysis | null | undefined,
): BuilderSectionRequestMap["publications"] {
  return buildArraySectionRequest(
    sessionId,
    "publications",
    doc.publications,
    (entry, index) =>
      buildLabel(entry.title, entry.publication, `Publication ${index + 1}`),
    analysis?.items ?? null,
    buildRecommendations(analysis?.recommendations),
    analysis?.ats_flags ?? [],
  );
}

function buildVolunteerRequest(
  sessionId: string,
  doc: NormalizedCvDocument,
  analysis: VolunteerAnalysis | null | undefined,
): BuilderSectionRequestMap["volunteer"] {
  return buildArraySectionRequest(
    sessionId,
    "volunteer",
    doc.volunteer_experience,
    (entry, index) =>
      buildLabel(entry.organization, entry.role, `Volunteer ${index + 1}`),
    analysis?.items ?? null,
    buildRecommendations(analysis?.recommendations),
    analysis?.ats_flags ?? [],
  );
}

function buildReferencesRequest(
  sessionId: string,
  doc: NormalizedCvDocument,
  analysis: ReferencesAnalysis | null | undefined,
): BuilderSectionRequestMap["references"] {
  return buildArraySectionRequest(
    sessionId,
    "references",
    doc.references,
    (entry, index) => buildLabel(entry.name, entry.company, `Reference ${index + 1}`),
    analysis?.items ?? null,
    buildRecommendations(analysis?.recommendations),
    analysis?.ats_flags ?? [],
  );
}

function buildAdditionalRequest(
  sessionId: string,
  doc: NormalizedCvDocument,
  analysis: AdditionalSectionsAnalysis | null | undefined,
): BuilderSectionRequestMap["additional"] {
  return buildArraySectionRequest(
    sessionId,
    "additional",
    doc.additional_sections,
    (entry, index) =>
      buildLabel(entry.section_name, `Additional section ${index + 1}`),
    analysis?.items ?? null,
    [],
    [],
  );
}

export function buildBuilderSuggestionRequest(
  sectionId: CvBuilderSectionId,
  sessionId: string,
  doc: NormalizedCvDocument,
  analysisData: PartialCVAnalysisResponse | null | undefined,
): BuilderSectionRequestMap[CvBuilderSectionId] {
  const analysis = getAnalysisBundle(analysisData);

  switch (sectionId) {
    case "contact":
      return buildContactRequest(sessionId, doc, analysis?.contact);
    case "summary":
      return buildSummaryRequest(sessionId, doc, analysis?.summary);
    case "experience":
      return buildExperienceRequest(sessionId, doc, analysis?.experience);
    case "education":
      return buildEducationRequest(sessionId, doc, analysis?.education);
    case "skills":
      return buildSkillsRequest(sessionId, doc, analysis?.skills);
    case "projects":
      return buildProjectsRequest(sessionId, doc, analysis?.projects);
    case "certifications":
      return buildCertificationsRequest(sessionId, doc, analysis?.certifications);
    case "languages":
      return buildLanguagesRequest(sessionId, doc, analysis?.languages);
    case "achievements":
      return buildAchievementsRequest(sessionId, doc, analysis?.achievements);
    case "publications":
      return buildPublicationsRequest(sessionId, doc, analysis?.publications);
    case "volunteer":
      return buildVolunteerRequest(sessionId, doc, analysis?.volunteer);
    case "references":
      return buildReferencesRequest(sessionId, doc, analysis?.references);
    case "additional":
      return buildAdditionalRequest(sessionId, doc, analysis?.additional_sections);
    default: {
      const unreachable: never = sectionId;
      return unreachable;
    }
  }
}

export function getSectionSnapshot(
  doc: NormalizedCvDocument,
  sectionId: CvBuilderSectionId,
): CvBuilderSectionSnapshotValueMap[CvBuilderSectionId] {
  switch (sectionId) {
    case "contact":
      return cloneBuilderValue(doc.contact_information);
    case "summary":
      return cloneBuilderValue(doc.professional_summary);
    case "experience":
      return cloneBuilderValue(doc.work_experience);
    case "education":
      return cloneBuilderValue(doc.education);
    case "skills":
      return cloneBuilderValue({
        technical_skills: doc.technical_skills,
        soft_skills: doc.soft_skills,
      });
    case "projects":
      return cloneBuilderValue(doc.projects);
    case "certifications":
      return cloneBuilderValue(doc.certifications);
    case "languages":
      return cloneBuilderValue(doc.languages);
    case "achievements":
      return cloneBuilderValue(doc.achievements);
    case "publications":
      return cloneBuilderValue(doc.publications);
    case "volunteer":
      return cloneBuilderValue(doc.volunteer_experience);
    case "references":
      return cloneBuilderValue(doc.references);
    case "additional":
      return cloneBuilderValue(doc.additional_sections);
    default: {
      const unreachable: never = sectionId;
      return unreachable;
    }
  }
}

export function replaceSectionSnapshot(
  doc: NormalizedCvDocument,
  sectionId: CvBuilderSectionId,
  snapshot: CvBuilderSectionSnapshotValueMap[CvBuilderSectionId],
): NormalizedCvDocument {
  switch (sectionId) {
    case "contact":
      return { ...doc, contact_information: cloneBuilderValue(snapshot as CvContactInformation) };
    case "summary":
      return {
        ...doc,
        professional_summary: cloneBuilderValue(snapshot as CvProfessionalSummary),
      };
    case "experience":
      return { ...doc, work_experience: cloneBuilderValue(snapshot as CvWorkExperience[]) };
    case "education":
      return { ...doc, education: cloneBuilderValue(snapshot as CvEducation[]) };
    case "skills": {
      const nextSkills = cloneBuilderValue(snapshot as CvBuilderSkillsSnapshot);
      return {
        ...doc,
        technical_skills: nextSkills.technical_skills,
        soft_skills: nextSkills.soft_skills,
      };
    }
    case "projects":
      return { ...doc, projects: cloneBuilderValue(snapshot as CvProject[]) };
    case "certifications":
      return { ...doc, certifications: cloneBuilderValue(snapshot as CvCertification[]) };
    case "languages":
      return { ...doc, languages: cloneBuilderValue(snapshot as NormalizedCvDocument["languages"]) };
    case "achievements":
      return {
        ...doc,
        achievements: cloneBuilderValue(snapshot as NormalizedCvDocument["achievements"]),
      };
    case "publications":
      return {
        ...doc,
        publications: cloneBuilderValue(snapshot as NormalizedCvDocument["publications"]),
      };
    case "volunteer":
      return {
        ...doc,
        volunteer_experience: cloneBuilderValue(snapshot as CvVolunteerExperience[]),
      };
    case "references":
      return { ...doc, references: cloneBuilderValue(snapshot as CvReference[]) };
    case "additional":
      return {
        ...doc,
        additional_sections: cloneBuilderValue(snapshot as CvAdditionalSection[]),
      };
    default: {
      const unreachable: never = sectionId;
      return unreachable;
    }
  }
}

function parseIndexedTarget(targetId: string) {
  const [section, indexText] = targetId.split(":");
  return {
    section,
    index: Number.parseInt(indexText ?? "", 10),
  };
}

function applyIndexedSuggestion<T>(
  currentEntries: T[],
  appliedTargets: Array<CvBuilderSuggestionResultAtom<T>>,
): T[] {
  const nextEntries = cloneBuilderValue(currentEntries);
  for (const appliedTarget of appliedTargets) {
    const { index } = parseIndexedTarget(appliedTarget.targetId);
    if (!Number.isFinite(index) || index < 0) {
      continue;
    }
    nextEntries[index] = cloneBuilderValue(appliedTarget.suggestion);
  }
  return nextEntries;
}

export function applyBuilderSuggestionResponse(
  doc: NormalizedCvDocument,
  response: CvBuilderSuggestionResponseEnvelope,
): NormalizedCvDocument {
  switch (response.sectionId) {
    case "contact": {
      const first = response.appliedTargets[0];
      return first
        ? {
            ...doc,
            contact_information: cloneBuilderValue(
              first.suggestion as CvContactInformation,
            ),
          }
        : doc;
    }
    case "summary": {
      const first = response.appliedTargets[0];
      return first
        ? {
            ...doc,
            professional_summary: cloneBuilderValue(
              first.suggestion as CvProfessionalSummary,
            ),
          }
        : doc;
    }
    case "experience":
      return {
        ...doc,
        work_experience: applyIndexedSuggestion(
          doc.work_experience,
          response.appliedTargets as Array<
            CvBuilderSuggestionResultAtom<CvWorkExperience>
          >,
        ),
      };
    case "education":
      return {
        ...doc,
        education: applyIndexedSuggestion(
          doc.education,
          response.appliedTargets as Array<CvBuilderSuggestionResultAtom<CvEducation>>,
        ),
      };
    case "skills": {
      let nextDoc = cloneBuilderValue(doc);
      for (const appliedTarget of response.appliedTargets as Array<
        CvBuilderSuggestionResultAtom<CvBuilderSkillCategoryValue>
      >) {
        const suggestion = appliedTarget.suggestion;
        if (suggestion.group === "technical") {
          nextDoc = {
            ...nextDoc,
            technical_skills: {
              ...nextDoc.technical_skills,
              [suggestion.category]: cloneBuilderValue(suggestion.values),
            },
          };
          continue;
        }
        nextDoc = {
          ...nextDoc,
          soft_skills: {
            ...nextDoc.soft_skills,
            [suggestion.category]: cloneBuilderValue(suggestion.values),
          },
        };
      }
      return nextDoc;
    }
    case "projects":
      return {
        ...doc,
        projects: applyIndexedSuggestion(
          doc.projects,
          response.appliedTargets as Array<CvBuilderSuggestionResultAtom<CvProject>>,
        ),
      };
    case "certifications":
      return {
        ...doc,
        certifications: applyIndexedSuggestion(
          doc.certifications,
          response.appliedTargets as Array<
            CvBuilderSuggestionResultAtom<CvCertification>
          >,
        ),
      };
    case "languages":
      return {
        ...doc,
        languages: applyIndexedSuggestion(
          doc.languages,
          response.appliedTargets as Array<
            CvBuilderSuggestionResultAtom<NormalizedCvDocument["languages"][number]>
          >,
        ),
      };
    case "achievements":
      return {
        ...doc,
        achievements: applyIndexedSuggestion(
          doc.achievements,
          response.appliedTargets as Array<
            CvBuilderSuggestionResultAtom<NormalizedCvDocument["achievements"][number]>
          >,
        ),
      };
    case "publications":
      return {
        ...doc,
        publications: applyIndexedSuggestion(
          doc.publications,
          response.appliedTargets as Array<
            CvBuilderSuggestionResultAtom<NormalizedCvDocument["publications"][number]>
          >,
        ),
      };
    case "volunteer":
      return {
        ...doc,
        volunteer_experience: applyIndexedSuggestion(
          doc.volunteer_experience,
          response.appliedTargets as Array<
            CvBuilderSuggestionResultAtom<CvVolunteerExperience>
          >,
        ),
      };
    case "references":
      return {
        ...doc,
        references: applyIndexedSuggestion(
          doc.references,
          response.appliedTargets as Array<CvBuilderSuggestionResultAtom<CvReference>>,
        ),
      };
    case "additional":
      return {
        ...doc,
        additional_sections: applyIndexedSuggestion(
          doc.additional_sections,
          response.appliedTargets as Array<
            CvBuilderSuggestionResultAtom<CvAdditionalSection>
          >,
        ),
      };
    default: {
      const unreachable: never = response.sectionId;
      return unreachable;
    }
  }
}

export function hasSuggestableTargets(
  doc: NormalizedCvDocument,
  analysisData: PartialCVAnalysisResponse | null | undefined,
  sectionId: CvBuilderSectionId,
) {
  return buildBuilderSuggestionRequest(sectionId, "preview", doc, analysisData)
    .sections.length > 0;
}

export { CV_BUILDER_SECTION_IDS };
