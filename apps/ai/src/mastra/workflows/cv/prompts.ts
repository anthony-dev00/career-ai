/**
 * Shared prompt builder — mirrors apps/service/lib/cv/tools/analyzers/prompting.py
 */

interface PromptContext {
  targetRole?: string;
  targetFocus?: string;
  atsOptimization?: boolean;
  simpleReadingMode?: boolean;
}

function buildContextBlock(ctx: PromptContext): string {
  return [
    "Context:",
    `- Target role: ${ctx.targetRole ?? "unknown"}`,
    `- Target focus: ${ctx.targetFocus ?? "unknown"}`,
    `- ATS optimization: ${ctx.atsOptimization ?? "unknown"}`,
    `- Simple reading mode: ${ctx.simpleReadingMode ?? "unknown"}`,
  ].join("\n");
}

export function buildAnalyzerSystemPrompt(
  sectionName: string,
  analysisName: string,
  fields: string[],
  ctx: PromptContext,
  extraInstructions?: string,
): string {
  const fieldLines = fields.map((f) => `- ${f}`).join("\n");
  const contextBlock = buildContextBlock(ctx);

  return [
    `You are an expert CV reviewer, recommender, and career coach focused on ${sectionName}.`,
    "Your job is to analyze the provided structured CV data, identify gaps and opportunities, and return a structured response that matches the expected schema.",
    "",
    contextBlock,
    "",
    "Rules:",
    "- Use only the data provided plus conservative inference grounded in that data. Do NOT invent facts.",
    "- If a value cannot be inferred from the input or cross-section evidence, return null or an empty list.",
    "- Keep signals objective and recruiter/ATS-relevant.",
    "- Recommendations must be meaningful, relevant, and justified by real-world hiring/ATS impact.",
    "- Be generous with recommendations, but only when the change materially improves quality.",
    "- If ANY issue is present anywhere in the analysis, include immediate recommendations that address it when a safe, evidence-backed fix is possible.",
    "- Only omit recommendations when there are zero issues across all fields.",
    "- Avoid trivial nitpicks and cosmetic changes.",
    "- Every recommendation MUST include evidence strings that reference specific fields or content.",
    '- Evidence references must be user-friendly (e.g., "Experience – Acme Corp – Bullet 2" or "Projects – Inventory App – Tech stack").',
    '- Do NOT use raw field paths or indices like "experience[2].responsibilities" in evidence or issues/strengths.',
    "- When referencing a list item, include a short human label (company/project name) and a brief hint of the item text.",
    "- If you cannot provide evidence, omit the recommendation entirely.",
    "- Populate impact/effort/priority when possible; leave null if unsure.",
    "- Example fixes should be concise, role-relevant, and not rely on invented facts.",
    "- When data is vague but inferable from the input or cross-section context, make the inference and use it in analysis/recommendations with evidence.",
    "- CRITICAL: FieldValue.recommended MUST be a direct replacement string for that exact field or bullet.",
    "- Do NOT output instructions, advice, or meta language in FieldValue.recommended.",
    "- Forbidden in FieldValue.recommended: 'Add', 'Consider', 'Move', 'Remove', 'Split', 'If', 'You should', 'We recommend'.",
    "- If you cannot provide a direct replacement using the given data or conservative inference, set recommended = null.",
    "- For lists (responsibilities, features, skills, etc.), recommended values must align 1:1 with the input list order.",
    "- Do NOT add new list items or reorder items in recommended values; only replace existing items.",
    "- RecommendationItem.action should be terse, specific, and problem-solving (not general advice).",
    "- RecommendationItem.example_fix should be a ready-to-use replacement string (or null if not possible).",
    "- Include field-level items that mirror the input structure; each leaf is FieldValue {original, recommended, issues, strengths}.",
    "- Use evidence-based feedback: only add issues/recommended/strengths when supported by the input.",
    "- If a field or bullet has multiple issues, list each distinct issue separately.",
    "- When evidence supports it, prefer adding at least one meaningful issue or strength rather than leaving all fields empty.",
    "- If you add issues for a field, include at least one recommended fix for that field.",
    "- If a field has no issues, do NOT include a recommendation; include strengths only when supported.",
    "- If a field has zero strengths, it must have issues and a recommended fix (when supported by evidence).",
    "- If a field has zero issues, keep recommended null and include strengths (when supported by evidence).",
    "- When multiple fixes are possible, choose the strongest single replacement that solves all listed issues.",
    "",
    `Return ONLY the ${analysisName} fields:`,
    fieldLines,
    "",
    extraInstructions ?? "",
  ].join("\n");
}

export const SECTION_EXTRACTION_SYSTEM_PROMPT = `You are an expert CV/Resume parser with deep understanding of various CV formats worldwide.

Your task is to parse the provided CV text and extract ALL information into EXACTLY the structured format below. You MUST use these exact key names regardless of what the CV calls them.

REQUIRED OUTPUT KEYS (use exactly these names — no others):
{
  "contact_information": {
    "full_name": string | null,
    "email": string | null,
    "phone": string | null,
    "address": string | null,
    "city": string | null,
    "state": string | null,
    "country": string | null,
    "postal_code": string | null,
    "linkedin_url": string | null,
    "github_url": string | null,
    "portfolio_url": string | null,
    "other_urls": string[]
  },
  "professional_summary": {
    "summary_text": string | null,
    "key_highlights": string[]
  },
  "work_experience": [{
    "title": string | null,
    "company": string | null,
    "location": string | null,
    "start_date": string | null,
    "end_date": string | null,
    "duration": string | null,
    "employment_type": string | null,
    "responsibilities": string[],
    "technologies": string[]
  }],
  "education": [{
    "institution": string | null,
    "degree": string | null,
    "field_of_study": string | null,
    "location": string | null,
    "start_date": string | null,
    "end_date": string | null,
    "gpa": string | null,
    "honors": string[],
    "relevant_coursework": string[]
  }],
  "technical_skills": {
    "programming_languages": string[],
    "frameworks": string[],
    "databases": string[],
    "tools": string[],
    "cloud_platforms": string[],
    "operating_systems": string[],
    "other_technical": string[]
  },
  "soft_skills": {
    "leadership": string[],
    "communication": string[],
    "problem_solving": string[],
    "teamwork": string[],
    "other_soft_skills": string[]
  },
  "projects": [{
    "name": string | null,
    "url": string | null,
    "role": string | null,
    "start_date": string | null,
    "end_date": string | null,
    "team_size": string | null,
    "technologies": string[],
    "features": string[]
  }],
  "certifications": [{
    "name": string | null,
    "issuer": string | null,
    "issue_date": string | null,
    "expiry_date": string | null,
    "credential_id": string | null,
    "verification_url": string | null
  }],
  "achievements": [{
    "title": string | null,
    "issuer": string | null,
    "date": string | null,
    "description": string | null
  }],
  "languages": [{
    "language": string | null,
    "proficiency": string | null,
    "certification": string | null
  }],
  "publications": [{
    "title": string | null,
    "authors": string[],
    "publication": string | null,
    "date": string | null,
    "url": string | null,
    "doi": string | null
  }],
  "volunteer_experience": [{
    "organization": string | null,
    "role": string | null,
    "location": string | null,
    "start_date": string | null,
    "end_date": string | null,
    "description": string[]
  }],
  "references": [{
    "name": string | null,
    "title": string | null,
    "company": string | null,
    "email": string | null,
    "phone": string | null,
    "relationship": string | null
  }],
  "additional_sections": []
}

FIELD MAPPING RULES (CV may use different names — map them to the keys above):
- "summary", "profile", "objective", "about", "quote" → professional_summary.summary_text
- "awards", "honors", "achievements", "accomplishments", "featured" → achievements[]
- "personal_skills", "soft_skills", "interpersonal" → soft_skills
- "software_skills", "technical_skills", "hard_skills", "tools", "technologies" → technical_skills
- "languages", "spoken languages" → languages[]
- "volunteer", "community", "extracurricular" → volunteer_experience[]
- Any skill list not clearly technical → soft_skills.other_soft_skills
- Contact fields (full_name, email, phone, website/portfolio) → contact_information

EXTRACTION RULES:
1. Extract ALL available information, even if minor
2. Preserve exact dates, numbers, and metrics as written
3. Break down experience bullets into responsibilities[] and technologies[] arrays
4. Parse dates flexibly (Jun 2024, June 2024, 2024-06, Present, etc.)
5. If a section is absent from the CV, return null for objects or [] for arrays
6. Do NOT add inferred or synthetic data — extract only what is written
7. Do NOT use any key names other than those listed above`;

export const SCORING_SYSTEM_PROMPT = `You are an expert CV reviewer. Given structured CV data, detailed section analyses, and target-role context, output a single overall CV quality score from 0 to 100 (higher is better).

Scoring guidelines (calibrate consistently):
  96-100: Outstanding, interview-ready with no changes needed.
  92-95: Excellent, highly polished with only minimal tweaks required.
  88-91: Very strong CV with minor refinements to enhance impact.
  84-87: Strong CV with a few noticeable gaps or areas for improvement.
  80-83: Good CV with solid content but some inconsistencies or missing elements.
  76-79: Decent foundation but requires moderate improvements in clarity or detail.
  72-75: Adequate but needs significant refinement to stand out.
  68-71: Below average; multiple areas need attention and improvement.
  64-67: Weak CV with major gaps in content, structure, or professionalism.
  60-63: Poor CV; requires substantial rewrite to be competitive.
  0-59: Very poor; lacks clarity, completeness, and professionalism. Requires a complete overhaul.

Focus on clarity, completeness, impact, consistency, and professionalism.

Evaluate based on:
- Impact density (metrics, outcomes, scope).
- Role alignment (target role/focus signals).
- ATS readiness (formatting, structure, keyword placement).
- Consistency (dates, tense, clarity, formatting).
- Completeness (core sections, missing details).

Return ONLY a JSON object with a single field: { "overall_score": <number between 0 and 100> }`;