import {
  type CvModel,
  type CvWithExtractedData,
  contactAnalysisSchema,
  summaryAnalysisSchema,
  experienceAnalysisSchema,
  educationAnalysisSchema,
  skillsAnalysisSchema,
  projectsAnalysisSchema,
  certificationsAnalysisSchema,
  achievementsAnalysisSchema,
  languagesAnalysisSchema,
  publicationsAnalysisSchema,
  volunteerAnalysisSchema,
  referencesAnalysisSchema,
} from "@thorneai/types/cv/schemas";
import { buildAnalyzerSystemPrompt } from "./prompts";
import { cvSectionAnalyzerAgent } from "../../agents/cv";
import { type CvSectionName } from "./constants";
import { cvWorkflowLogger } from "../../logger";

const STRUCTURED_OUTPUT_INSTRUCTIONS = "Return only valid JSON that matches the schema exactly.";

async function runCvAnalysis<T>(
  systemPrompt: string,
  userMessage: string,
  schema: { parse: (data: unknown) => T },
): Promise<T> {
  const result = await cvSectionAnalyzerAgent.generate(
    [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage },
    ],
    { structuredOutput: { schema: schema as never, instructions: STRUCTURED_OUTPUT_INSTRUCTIONS } } as never,
  );
  if (result.error || !result.object) {
    throw result.error ?? new Error("CV section analysis failed.");
  }
  return schema.parse(result.object);
}

type PromptCtx = {
  targetRole?: string;
  targetFocus?: string;
  atsOptimization?: boolean;
  simpleReadingMode?: boolean;
};

export async function analyzeSection(
  sectionName: CvSectionName,
  cvData: CvModel,
  input: CvWithExtractedData,
): Promise<{ section: CvSectionName; result: unknown; error?: string }> {
  const promptCtx: PromptCtx = {
    targetRole: input.targetRole,
    targetFocus: input.targetFocus,
    atsOptimization: input.atsOptimization,
    simpleReadingMode: input.simpleReadingMode,
  };

  cvWorkflowLogger.info("analyzeSection start", { section: sectionName });

  try {
    switch (sectionName) {
      case "contact": {
        const data = await runCvAnalysis(
          buildAnalyzerSystemPrompt(
            "contact information quality",
            "ContactAnalysis",
            [
              "completeness_score (0-1)",
              "formatting_score (0-1)",
              "link_health { invalid_urls, missing_scheme }",
              "email_health { deliverability, issues }",
              "phone_health { status, region_guess, issues }",
              "location_clarity { granularity, relocation_remote_clarity, issues }",
              "link_presence { notes }",
              "ats_flags (list)",
              "recommendations (list of RecommendationItem)",
              "items: { full_name, email, phone, address, city, state, country, postal_code, linkedin_url, github_url, portfolio_url, other_urls } — each field is FieldValue { original, recommended, issues[], strengths[] }",
            ],
            promptCtx,
            "- Score completeness based on the presence of name, email, phone, location, and key links.\n" +
            "- Assess formatting for consistency (spacing, separators, casing, URL format).\n" +
            "- Flag ATS risks: non-standard symbols, missing protocols, or visually hidden text.\n" +
            "- For each URL field (linkedin_url, github_url, portfolio_url): if the value is null, empty, or missing, set items.<field>.issues to ['Missing'] and items.<field>.original to null. Do NOT leave the issues array empty for absent links.\n" +
            "- If github_url is null or missing, add an issue to items.github_url.issues explaining it is absent and (if target role is technical) add a recommendation to add it.\n" +
            "- If linkedin_url is null or missing, add an issue to items.linkedin_url.issues explaining it is absent.\n" +
            "- ALWAYS populate items with FieldValue for every field in the schema, even if the field is absent from the input — set original to null and populate issues accordingly.",
          ),
          `Analyze this contact information and return ContactAnalysis.\n\nContact JSON:\n${JSON.stringify(cvData.contact_information)}`,
          contactAnalysisSchema,
        );
        return { section: "contact", result: data };
      }

      case "summary": {
        const data = await runCvAnalysis(
          buildAnalyzerSystemPrompt(
            "professional summary quality",
            "SummaryAnalysis",
            [
              "length_words (int)",
              "impact_density (0-1)",
              "keyword_alignment (0-1)",
              "clarity_score (0-1)",
              "role_target_alignment (0-1)",
              "value_proposition_clarity (0-1)",
              "specificity_score (0-1)",
              "focus_statement_present (bool)",
              "keyword_stuffing_risk (low|medium|high)",
              "ats_flags (list)",
              "recommendations (list of RecommendationItem)",
              "items: { summary_text, key_highlights[] } — each field is FieldValue { original, recommended, issues[], strengths[] }. ALWAYS populate even if no issues.",
            ],
            promptCtx,
          ),
          `Analyze this professional summary.\n\nSummary JSON:\n${JSON.stringify(cvData.professional_summary)}`,
          summaryAnalysisSchema,
        );
        return { section: "summary", result: data };
      }

      case "experience": {
        const data = await runCvAnalysis(
          buildAnalyzerSystemPrompt(
            "work experience quality",
            "ExperienceAnalysis",
            [
              "chronology { gaps, overlaps, date_inconsistencies }",
              "metrics { quantified_bullets_ratio, action_verb_diversity, avg_bullet_length, passive_voice_ratio }",
              "signals { role_progression, leadership_evidence, ownership_evidence }",
              "alignment { target_role_alignment, missing_role_keywords }",
              "scope_signal { clarity, missing_scope_elements, evidence }",
              "quality { tense_consistency, bullet_quality_flags, tool_specificity_score }",
              "ats_flags (list)",
              "recommendations (list of RecommendationItem)",
              "items: array of per-job objects, one per work experience entry. Each: { title, company, location, start_date, end_date, duration, employment_type, responsibilities[], technologies[] } — every field is FieldValue { original, recommended, issues[], strengths[] }. ALWAYS populate for every job entry.",
            ],
            promptCtx,
          ),
          `Analyze this work experience.\n\nExperience JSON:\n${JSON.stringify(cvData.work_experience)}`,
          experienceAnalysisSchema,
        );
        return { section: "experience", result: data };
      }

      case "education": {
        const data = await runCvAnalysis(
          buildAnalyzerSystemPrompt(
            "education section quality",
            "EducationAnalysis",
            [
              "chronology { date_inconsistencies, missing_grad_dates }",
              "signals { academic_strength }",
              "coverage { missing_gpa_when_strong, missing_honors }",
              "degree_standardization_issues (list)",
              "coursework_relevance (low|medium|high)",
              "gpa_recommendation (include|omit|optional|unknown)",
              "graduation_clarity (clear|partial|missing)",
              "ats_flags (list)",
              "recommendations (list of RecommendationItem)",
              "items: array of per-school objects, one per education entry. Each: { institution, degree, field_of_study, location, start_date, end_date, gpa, honors[], relevant_coursework[] } — every field is FieldValue { original, recommended, issues[], strengths[] }. ALWAYS populate for every education entry.",
            ],
            promptCtx,
          ),
          `Analyze this education section.\n\nEducation JSON:\n${JSON.stringify(cvData.education)}`,
          educationAnalysisSchema,
        );
        return { section: "education", result: data };
      }

      case "skills": {
        const data = await runCvAnalysis(
          buildAnalyzerSystemPrompt(
            "skills section quality",
            "SkillsAnalysis",
            [
              "coverage { skills_used_not_listed, skills_listed_not_used }",
              "distribution { technical_count, soft_count, category_balance }",
              "redundancy { duplicate_skills }",
              "taxonomy_completeness (low|medium|high)",
              "stack_coherence (low|medium|high)",
              "depth_signal (low|medium|high)",
              "missing_essentials (list)",
              "keyword_stuffing_risk (low|medium|high)",
              "ats_flags (list)",
              "recommendations (list of RecommendationItem)",
              "items: { technical_skills: { programming_languages[], frameworks[], databases[], tools[], cloud_platforms[], operating_systems[], other_technical[] }, soft_skills: { leadership[], communication[], problem_solving[], teamwork[], other_soft_skills[] } } — every skill entry is FieldValue { original, recommended, issues[], strengths[] }. ALWAYS populate.",
            ],
            promptCtx,
          ),
          `Analyze these skills.\n\nTechnical skills:\n${JSON.stringify(cvData.technical_skills)}\n\nSoft skills:\n${JSON.stringify(cvData.soft_skills)}\n\nWork experience (for cross-reference):\n${JSON.stringify(cvData.work_experience?.map((e: any) => ({ title: e.title, technologies: e.technologies, responsibilities: e.responsibilities })))}`,
          skillsAnalysisSchema,
        );
        return { section: "skills", result: data };
      }

      case "projects": {
        const data = await runCvAnalysis(
          buildAnalyzerSystemPrompt(
            "projects section quality",
            "ProjectsAnalysis",
            [
              "metrics { outcome_ratio, quantified_bullets_ratio }",
              "coverage { missing_links, missing_technologies }",
              "signals { impact_evidence }",
              "purpose_clarity_score (0-1)",
              "tech_depth_score (0-1)",
              "relevance_to_target (0-1)",
              "open_source_polish { missing_readme, missing_tests, missing_demo }",
              "ats_flags (list)",
              "recommendations (list of RecommendationItem)",
              "items: array of per-project objects, one per project. Each: { name, url, role, start_date, end_date, team_size, technologies[], features[] } — every field is FieldValue { original, recommended, issues[], strengths[] }. ALWAYS populate for every project.",
            ],
            promptCtx,
          ),
          `Analyze these projects.\n\nProjects JSON:\n${JSON.stringify(cvData.projects)}`,
          projectsAnalysisSchema,
        );
        return { section: "projects", result: data };
      }

      case "certifications": {
        const data = await runCvAnalysis(
          buildAnalyzerSystemPrompt(
            "certifications section quality",
            "CertificationsAnalysis",
            [
              "coverage { missing_dates, missing_issuer }",
              "signals { currency_status, credibility_level }",
              "relevance_score (0-1)",
              "ats_flags (list)",
              "recommendations (list of RecommendationItem)",
              "items: array of per-certification objects, one per certification. Each: { name, issuer, issue_date, expiry_date, credential_id, verification_url } — every field is FieldValue { original, recommended, issues[], strengths[] }. ALWAYS populate for every certification entry.",
            ],
            promptCtx,
          ),
          `Analyze these certifications.\n\nCertifications JSON:\n${JSON.stringify(cvData.certifications)}`,
          certificationsAnalysisSchema,
        );
        return { section: "certifications", result: data };
      }

      case "achievements": {
        const data = await runCvAnalysis(
          buildAnalyzerSystemPrompt(
            "achievements section quality",
            "AchievementsAnalysis",
            [
              "metrics { quantified_ratio }",
              "coverage { missing_dates, missing_issuer }",
              "leadership_signal (low|medium|high)",
              "community_impact (low|medium|high)",
              "credibility_signal (low|medium|high)",
              "ats_flags (list)",
              "recommendations (list of RecommendationItem)",
              "items: array of per-achievement objects, one per achievement. Each: { title, issuer, date, description } — every field is FieldValue { original, recommended, issues[], strengths[] }. ALWAYS populate for every achievement entry.",
            ],
            promptCtx,
          ),
          `Analyze these achievements.\n\nAchievements JSON:\n${JSON.stringify(cvData.achievements)}`,
          achievementsAnalysisSchema,
        );
        return { section: "achievements", result: data };
      }

      case "languages": {
        const data = await runCvAnalysis(
          buildAnalyzerSystemPrompt(
            "languages section quality",
            "LanguagesAnalysis",
            [
              "coverage { missing_proficiency, missing_certification }",
              "relevance_score (0-1)",
              "proficiency_clarity (low|medium|high)",
              "redundancy_flags (list)",
              "ats_flags (list)",
              "recommendations (list of RecommendationItem)",
              "items: array of per-language objects, one per language. Each: { language, proficiency, certification } — every field is FieldValue { original, recommended, issues[], strengths[] }. ALWAYS populate for every language entry.",
            ],
            promptCtx,
          ),
          `Analyze these languages.\n\nLanguages JSON:\n${JSON.stringify(cvData.languages)}`,
          languagesAnalysisSchema,
        );
        return { section: "languages", result: data };
      }

      case "publications": {
        const data = await runCvAnalysis(
          buildAnalyzerSystemPrompt(
            "publications section quality",
            "PublicationsAnalysis",
            [
              "coverage { missing_venue, missing_date, missing_url_or_doi }",
              "credibility_signal (low|medium|high)",
              "relevance_score (0-1)",
              "author_role_clarity (low|medium|high)",
              "ats_flags (list)",
              "recommendations (list of RecommendationItem)",
              "items: array of per-publication objects, one per publication. Each: { title, authors[], publication, date, url, doi } — every field is FieldValue { original, recommended, issues[], strengths[] }. ALWAYS populate for every publication entry.",
            ],
            promptCtx,
          ),
          `Analyze these publications.\n\nPublications JSON:\n${JSON.stringify(cvData.publications)}`,
          publicationsAnalysisSchema,
        );
        return { section: "publications", result: data };
      }

      case "volunteer": {
        const data = await runCvAnalysis(
          buildAnalyzerSystemPrompt(
            "volunteer experience quality",
            "VolunteerAnalysis",
            [
              "chronology { missing_dates, date_inconsistencies }",
              "impact_signal (low|medium|high)",
              "leadership_signal (low|medium|high)",
              "relevance_score (0-1)",
              "ats_flags (list)",
              "recommendations (list of RecommendationItem)",
              "items: array of per-entry objects, one per volunteer experience. Each: { organization, role, location, start_date, end_date, description[] } — every field is FieldValue { original, recommended, issues[], strengths[] }. ALWAYS populate for every entry.",
            ],
            promptCtx,
          ),
          `Analyze this volunteer experience.\n\nVolunteer JSON:\n${JSON.stringify(cvData.volunteer_experience)}`,
          volunteerAnalysisSchema,
        );
        return { section: "volunteer", result: data };
      }

      case "references": {
        const data = await runCvAnalysis(
          buildAnalyzerSystemPrompt(
            "references section quality",
            "ReferencesAnalysis",
            [
              "completeness_score (0-1)",
              "consent_risk (low|medium|high)",
              "formatting_issues (list)",
              "ats_flags (list)",
              "recommendations (list of RecommendationItem)",
              "items: array of per-reference objects, one per reference. Each: { name, title, company, email, phone, relationship } — every field is FieldValue { original, recommended, issues[], strengths[] }. ALWAYS populate for every reference entry.",
            ],
            promptCtx,
          ),
          `Analyze these references.\n\nReferences JSON:\n${JSON.stringify(cvData.references)}`,
          referencesAnalysisSchema,
        );
        return { section: "references", result: data };
      }

      default:
        cvWorkflowLogger.warn("analyzeSection unknown section", { section: sectionName });
        return { section: sectionName, result: null };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Unknown error";
    cvWorkflowLogger.error("analyzeSection error", { section: sectionName, err });
    return {
      section: sectionName,
      result: null,
      error: msg,
    };
  }
}
