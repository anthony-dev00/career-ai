import { z } from "zod";

// ---------------------------------------------------------------------------
// Shared primitives
// ---------------------------------------------------------------------------

const qualityLevel = z
  .enum(["low", "medium", "high"])
  .nullable()
  .describe("Quality signal: 'low', 'medium', or 'high'. Null if not assessed.");

const clarityLevel = z
  .enum(["clear", "partial", "missing"])
  .nullable()
  .describe("Clarity signal: 'clear', 'partial', or 'missing'. Null if not assessed.");

const recommendationImpact = z
  .enum(["low", "medium", "high"])
  .nullable()
  .describe("Expected impact of applying this recommendation: 'low', 'medium', or 'high'.");

const recommendationEffort = z
  .enum(["low", "medium", "high"])
  .nullable()
  .describe("Effort required to apply this recommendation: 'low', 'medium', or 'high'.");

const recommendationPriority = z
  .enum(["low", "medium", "high", "critical"])
  .nullable()
  .describe("Priority of this recommendation: 'low', 'medium', 'high', or 'critical'.");

export const recommendationItemSchema = z.object({
  title: z.string().describe("Short title summarising the recommendation (e.g. 'Add quantified achievements')."),
  action: z.string().describe("Concrete action the candidate should take to address this recommendation."),
  rationale: z.string().describe("Why this recommendation matters for this specific CV."),
  impact: recommendationImpact.optional(),
  effort: recommendationEffort.optional(),
  priority: recommendationPriority.optional(),
  evidence: z.array(z.string()).default([]).describe("Quotes or excerpts from the CV that support this recommendation."),
  example_fix: z.string().nullable().describe("An example of what the improved text could look like. Null if not applicable."),
});

export const fieldValueSchema = z.object({
  original: z.string().nullable().describe("The original value as it appears in the CV. Null if the field was absent."),
  recommended: z.string().nullable().describe("A suggested improved value for this field. Null if no change is needed."),
  issues: z.array(z.string()).default([]).describe("List of issues detected with the original value."),
  strengths: z.array(z.string()).default([]).describe("List of strengths or positive aspects of the original value."),
});

// ---------------------------------------------------------------------------
// CV extracted data schemas (raw values — mirrors Python CVModel)
// ---------------------------------------------------------------------------

export const contactInformationSchema = z.object({
  full_name: z.string().nullable().describe("Candidate's full name as it appears on the CV."),
  email: z.string().nullable().describe("Primary email address."),
  phone: z.string().nullable().describe("Primary phone number including country code if present."),
  address: z.string().nullable().describe("Street address or PO box."),
  city: z.string().nullable().describe("City of residence."),
  state: z.string().nullable().describe("State or province of residence."),
  country: z.string().nullable().describe("Country of residence."),
  postal_code: z.string().nullable().describe("Postal or ZIP code."),
  linkedin_url: z.string().nullable().describe("Full LinkedIn profile URL."),
  github_url: z.string().nullable().describe("Full GitHub profile URL."),
  portfolio_url: z.string().nullable().describe("Personal portfolio or website URL."),
  other_urls: z.array(z.string()).default([]).describe("Any other URLs present in the contact section."),
});

export const professionalSummarySchema = z.object({
  summary_text: z.string().nullable().describe("The full text of the professional summary or objective statement."),
  key_highlights: z.array(z.string()).default([]).describe("Notable highlights or achievements extracted from the summary."),
});

export const workExperienceSchema = z.object({
  title: z.string().nullable().describe("Job title or position held."),
  company: z.string().nullable().describe("Name of the employer or organisation."),
  location: z.string().nullable().describe("Work location (city, country, or 'Remote')."),
  start_date: z.string().nullable().describe("Start date of the role (e.g. 'Jan 2020' or '2020-01')."),
  end_date: z.string().nullable().describe("End date of the role, or 'Present' if current."),
  duration: z.string().nullable().describe("Computed or stated duration of the role (e.g. '2 years 3 months')."),
  employment_type: z.string().nullable().describe("Employment type: full-time, part-time, contract, freelance, internship, etc."),
  responsibilities: z.array(z.string()).default([]).describe("Bullet points describing responsibilities and achievements in this role."),
  technologies: z.array(z.string()).default([]).describe("Technologies, tools, or frameworks mentioned in this role."),
});

export const educationSchema = z.object({
  institution: z.string().nullable().describe("Name of the educational institution."),
  degree: z.string().nullable().describe("Degree or qualification obtained (e.g. 'BSc', 'MBA')."),
  field_of_study: z.string().nullable().describe("Major, subject area, or field of study."),
  location: z.string().nullable().describe("Location of the institution."),
  start_date: z.string().nullable().describe("Start date of the programme."),
  end_date: z.string().nullable().describe("End date or expected graduation date."),
  gpa: z.string().nullable().describe("GPA or grade achieved, as stated on the CV."),
  honors: z.array(z.string()).default([]).describe("Honours, distinctions, or awards received."),
  relevant_coursework: z.array(z.string()).default([]).describe("Relevant courses listed by the candidate."),
});

export const technicalSkillsSchema = z.object({
  programming_languages: z.array(z.string()).default([]).describe("Programming languages listed (e.g. Python, TypeScript, Go)."),
  frameworks: z.array(z.string()).default([]).describe("Frameworks and libraries listed (e.g. React, FastAPI, Spring)."),
  databases: z.array(z.string()).default([]).describe("Databases and data stores listed (e.g. PostgreSQL, Redis, MongoDB)."),
  tools: z.array(z.string()).default([]).describe("Developer tools listed (e.g. Git, Docker, Webpack)."),
  cloud_platforms: z.array(z.string()).default([]).describe("Cloud platforms and services listed (e.g. AWS, GCP, Azure)."),
  operating_systems: z.array(z.string()).default([]).describe("Operating systems listed (e.g. Linux, macOS, Windows)."),
  other_technical: z.array(z.string()).default([]).describe("Other technical skills that do not fit the above categories."),
});

export const softSkillsSchema = z.object({
  leadership: z.array(z.string()).default([]).describe("Leadership-related soft skills mentioned."),
  communication: z.array(z.string()).default([]).describe("Communication-related soft skills mentioned."),
  problem_solving: z.array(z.string()).default([]).describe("Problem-solving or analytical soft skills mentioned."),
  teamwork: z.array(z.string()).default([]).describe("Teamwork and collaboration soft skills mentioned."),
  other_soft_skills: z.array(z.string()).default([]).describe("Other soft skills that do not fit the above categories."),
});

export const projectSchema = z.object({
  name: z.string().nullable().describe("Name or title of the project."),
  technologies: z.array(z.string()).default([]).describe("Technologies used in the project."),
  url: z.string().nullable().describe("URL to the live project, repository, or demo."),
  start_date: z.string().nullable().describe("Project start date."),
  end_date: z.string().nullable().describe("Project end date or 'Present' if ongoing."),
  team_size: z.string().nullable().describe("Number of people involved (e.g. '3', 'solo', '~10')."),
  role: z.string().nullable().describe("The candidate's specific role on the project."),
  features: z.array(z.string()).default([]).describe("Key features or contributions described for this project."),
});

export const certificationSchema = z.object({
  name: z.string().nullable().describe("Full name of the certification or credential."),
  issuer: z.string().nullable().describe("Issuing organisation (e.g. AWS, Google, PMI)."),
  issue_date: z.string().nullable().describe("Date the certification was issued."),
  expiry_date: z.string().nullable().describe("Expiry or renewal date. Null if does not expire."),
  credential_id: z.string().nullable().describe("Unique credential ID or licence number."),
  verification_url: z.string().nullable().describe("URL to verify the credential."),
});

export const languageSchema = z.object({
  language: z.string().nullable().describe("Name of the language (e.g. English, Spanish)."),
  proficiency: z.string().nullable().describe("Proficiency level (e.g. Native, Fluent, B2, Conversational)."),
  certification: z.string().nullable().describe("Any formal language certification held (e.g. IELTS, DELF)."),
});

export const achievementSchema = z.object({
  title: z.string().nullable().describe("Title or name of the award or achievement."),
  issuer: z.string().nullable().describe("Organisation or body that issued the award."),
  date: z.string().nullable().describe("Date the achievement was received."),
  description: z.preprocess(
    (v) => (Array.isArray(v) ? v.join(" ") : v),
    z.string().nullable().describe("Description of the achievement and its significance."),
  ),
});

export const publicationSchema = z.object({
  title: z.string().nullable().describe("Title of the publication, paper, or article."),
  authors: z.array(z.string()).default([]).describe("List of authors as they appear on the publication."),
  publication: z.string().nullable().describe("Name of the journal, conference, or venue."),
  date: z.string().nullable().describe("Publication or presentation date."),
  url: z.string().nullable().describe("URL to the publication online."),
  doi: z.string().nullable().describe("Digital Object Identifier (DOI) for the publication."),
});

export const volunteerExperienceSchema = z.object({
  organization: z.string().nullable().describe("Name of the organisation where volunteer work was done."),
  role: z.string().nullable().describe("Volunteer role or position title."),
  location: z.string().nullable().describe("Location of the volunteer activity."),
  start_date: z.string().nullable().describe("Start date of the volunteer engagement."),
  end_date: z.string().nullable().describe("End date of the volunteer engagement, or 'Present'."),
  description: z.array(z.string()).default([]).describe("Bullet points describing activities and contributions."),
});

export const referenceSchema = z.object({
  name: z.string().nullable().describe("Full name of the reference."),
  title: z.string().nullable().describe("Job title of the reference."),
  company: z.string().nullable().describe("Company or organisation where the reference works."),
  email: z.string().nullable().describe("Email address of the reference."),
  phone: z.string().nullable().describe("Phone number of the reference."),
  relationship: z.string().nullable().describe("The candidate's professional relationship to this reference."),
});

export const additionalSectionItemSchema = z.object({
  name: z.string().nullable().describe("Name or label of this item within the additional section."),
  summary: z.string().nullable().describe("Brief summary or description of this item."),
});

export const additionalSectionSchema = z.object({
  section_name: z.string().nullable().describe("Name of the additional section (e.g. 'Interests', 'Memberships')."),
  content: z.string().nullable().describe("Raw text content of the section if not structured into items."),
  structured_items: z.array(additionalSectionItemSchema).default([]).describe("Structured items extracted from this section."),
});

export const cvModelSchema = z.object({
  contact_information: contactInformationSchema.nullable().describe("Candidate contact details extracted from the CV header."),
  professional_summary: professionalSummarySchema.nullable().describe("Professional summary or objective statement."),
  work_experience: z.array(workExperienceSchema).default([]).describe("Chronological list of work experience entries."),
  education: z.array(educationSchema).default([]).describe("List of education entries in reverse chronological order."),
  technical_skills: technicalSkillsSchema.nullable().describe("Technical skills categorised by type."),
  soft_skills: softSkillsSchema.nullable().describe("Soft skills categorised by type."),
  projects: z.array(projectSchema).default([]).describe("Personal or professional projects listed on the CV."),
  certifications: z.array(certificationSchema).default([]).describe("Certifications and professional credentials."),
  languages: z.array(languageSchema).default([]).describe("Languages the candidate speaks."),
  achievements: z.array(achievementSchema).default([]).describe("Awards, honours, and notable achievements."),
  publications: z.array(publicationSchema).default([]).describe("Academic or professional publications."),
  volunteer_experience: z.array(volunteerExperienceSchema).default([]).describe("Volunteer and community engagement history."),
  references: z.array(referenceSchema).default([]).describe("Professional references listed on the CV."),
  additional_sections: z.array(additionalSectionSchema).default([]).describe("Any other sections found in the CV that don't map to a standard category."),
});

// ---------------------------------------------------------------------------
// Analysis schemas (mirrors Python analyzers/schema.py)
// ---------------------------------------------------------------------------

// Contact
export const contactAnalysisSchema = z.object({
  completeness_score: z.number().nullable().describe("0–1 score reflecting how complete the contact section is."),
  formatting_score: z.number().nullable().describe("0–1 score reflecting how well-formatted the contact details are."),
  link_health: z
    .object({
      invalid_urls: z.array(z.string()).default([]).describe("URLs that are malformed or return errors."),
      missing_scheme: z.array(z.string()).default([]).describe("URLs missing http:// or https:// scheme."),
    })
    .default({ invalid_urls: [], missing_scheme: [] })
    .describe("Health status of URLs in the contact section."),
  email_health: z
    .object({
      deliverability: z
        .enum(["strong", "ok", "risky", "unknown"])
        .nullable()
        .optional()
        .describe("Deliverability assessment: 'strong' (reputable domain), 'ok', 'risky' (disposable/uncommon), 'unknown'."),
      issues: z.array(z.string()).default([]).describe("Specific issues found with the email address."),
    })
    .default({ issues: [] })
    .describe("Analysis of the email address quality and deliverability."),
  phone_health: z
    .object({
      status: z
        .enum(["clean", "needs_formatting", "missing", "unknown"])
        .nullable()
        .optional()
        .describe("Phone number status: 'clean', 'needs_formatting', 'missing', or 'unknown'."),
      region_guess: z.string().nullable().optional().describe("Guessed country/region based on the phone number format."),
      issues: z.array(z.string()).default([]).describe("Specific issues with the phone number."),
    })
    .default({ issues: [] })
    .describe("Analysis of the phone number format and validity."),
  location_clarity: z
    .object({
      granularity: clarityLevel.optional().describe("How granular the location information is."),
      relocation_remote_clarity: z
        .enum(["clear", "unclear", "missing"])
        .nullable()
        .optional()
        .describe("Whether relocation willingness or remote preference is stated."),
      issues: z.array(z.string()).default([]).describe("Issues with location information."),
    })
    .default({ issues: [] })
    .describe("Analysis of location detail and clarity."),
  link_presence: z
    .object({ notes: z.array(z.string()).default([]).describe("Notes about which professional profile links are present or missing.") })
    .default({ notes: [] })
    .describe("Assessment of professional links (LinkedIn, GitHub, portfolio)."),
  ats_flags: z.array(z.string()).default([]).describe("ATS-specific issues detected in the contact section."),
  recommendations: z.array(recommendationItemSchema).default([]).describe("Actionable recommendations to improve the contact section."),
  items: z
    .object({
      full_name: fieldValueSchema.nullable().describe("Analysis of the full name field."),
      email: fieldValueSchema.nullable().describe("Analysis of the email field."),
      phone: fieldValueSchema.nullable().describe("Analysis of the phone field."),
      address: fieldValueSchema.nullable().describe("Analysis of the address field."),
      city: fieldValueSchema.nullable().describe("Analysis of the city field."),
      state: fieldValueSchema.nullable().describe("Analysis of the state field."),
      country: fieldValueSchema.nullable().describe("Analysis of the country field."),
      postal_code: fieldValueSchema.nullable().describe("Analysis of the postal code field."),
      linkedin_url: fieldValueSchema.nullable().describe("Analysis of the LinkedIn URL."),
      github_url: fieldValueSchema.nullable().describe("Analysis of the GitHub URL."),
      portfolio_url: fieldValueSchema.nullable().describe("Analysis of the portfolio URL."),
      other_urls: z.array(fieldValueSchema).default([]).describe("Analysis of any other URLs."),
    })
    .nullable()
    .optional()
    .describe("Per-field analysis of contact information values."),
});

// Summary
export const summaryAnalysisSchema = z.object({
  length_words: z.number().nullable().describe("Word count of the professional summary."),
  impact_density: z.number().nullable().describe("0–1 score for the density of impactful, achievement-oriented language."),
  keyword_alignment: z.number().nullable().describe("0–1 score for alignment of summary keywords with the target role."),
  clarity_score: z.number().nullable().describe("0–1 score for how clearly the summary communicates the candidate's value."),
  role_target_alignment: z.number().nullable().describe("0–1 score for how well the summary targets the intended role."),
  value_proposition_clarity: z.number().nullable().describe("0–1 score for how clearly the unique value proposition is stated."),
  specificity_score: z.number().nullable().describe("0–1 score for specificity — avoids vague generalities and uses concrete details."),
  focus_statement_present: z.boolean().nullable().describe("Whether the summary contains a clear focus or positioning statement."),
  keyword_stuffing_risk: qualityLevel.optional().describe("Risk level that the summary reads as keyword-stuffed rather than natural."),
  ats_flags: z.array(z.string()).default([]).describe("ATS-specific issues detected in the summary."),
  recommendations: z.array(recommendationItemSchema).default([]).describe("Actionable recommendations to improve the professional summary."),
  items: z
    .object({
      summary_text: fieldValueSchema.nullable().describe("Analysis of the summary text."),
      key_highlights: z.array(fieldValueSchema).default([]).describe("Per-highlight analysis of key summary points."),
    })
    .nullable()
    .optional()
    .describe("Per-field analysis of summary values."),
});

// Experience
export const experienceAnalysisSchema = z.object({
  chronology: z
    .object({
      gaps: z.array(z.string()).default([]).describe("Employment gaps detected, described in plain language (e.g. 'Gap of 8 months between Role A and Role B')."),
      overlaps: z.array(z.string()).default([]).describe("Overlapping date ranges between roles."),
      date_inconsistencies: z.array(z.string()).default([]).describe("Inconsistent or ambiguous date formats detected."),
    })
    .default({ gaps: [], overlaps: [], date_inconsistencies: [] })
    .describe("Chronological integrity analysis of work experience."),
  metrics: z
    .object({
      quantified_bullets_ratio: z.number().nullable().describe("Ratio (0–1) of bullet points that include quantified achievements."),
      action_verb_diversity: z.number().nullable().describe("0–1 score for variety of strong action verbs used across bullets."),
      avg_bullet_length: z.number().nullable().describe("Average word count per responsibility bullet point."),
      passive_voice_ratio: z.number().nullable().describe("Ratio (0–1) of bullets written in passive voice."),
    })
    .default({
      quantified_bullets_ratio: null,
      action_verb_diversity: null,
      avg_bullet_length: null,
      passive_voice_ratio: null,
    })
    .describe("Quantitative writing quality metrics across all experience bullets."),
  signals: z
    .object({
      role_progression: qualityLevel.optional().describe("Signal for career progression — whether roles show increasing seniority or scope."),
      leadership_evidence: qualityLevel.optional().describe("Signal for leadership experience across roles."),
      ownership_evidence: qualityLevel.optional().describe("Signal for demonstrated ownership of projects or outcomes."),
    })
    .default({})
    .describe("Qualitative signals derived from the experience section."),
  alignment: z
    .object({
      target_role_alignment: z.number().nullable().optional().describe("0–1 score for how well the experience aligns with the target role."),
      missing_role_keywords: z.array(z.string()).default([]).describe("Keywords expected for the target role that are absent from the experience section."),
    })
    .default({ missing_role_keywords: [] })
    .describe("Alignment of the experience section with the target role or job description."),
  scope_signal: z
    .object({
      clarity: qualityLevel.optional().describe("How clearly the scope of each role (team size, budget, impact) is communicated."),
      missing_scope_elements: z.array(z.string()).default([]).describe("Scope elements that are absent (e.g. team size, budget, geographic reach)."),
      evidence: z.array(z.string()).default([]).describe("Excerpts that demonstrate strong scope communication."),
    })
    .default({ missing_scope_elements: [], evidence: [] })
    .describe("Analysis of how well the candidate communicates scope and scale of impact."),
  quality: z
    .object({
      tense_consistency: z
        .enum(["consistent", "mixed", "unknown"])
        .nullable()
        .optional()
        .describe("Whether bullet points use consistent tense: 'consistent', 'mixed', or 'unknown'."),
      bullet_quality_flags: z.array(z.string()).default([]).describe("Specific quality issues with individual bullets (e.g. 'weak verb', 'missing outcome')."),
      tool_specificity_score: z.number().nullable().optional().describe("0–1 score for how specifically tools and technologies are named."),
    })
    .default({ bullet_quality_flags: [] })
    .describe("Writing quality analysis of experience bullet points."),
  ats_flags: z.array(z.string()).default([]).describe("ATS-specific issues detected in the experience section."),
  recommendations: z.array(recommendationItemSchema).default([]).describe("Actionable recommendations to improve the experience section."),
  items: z
    .array(
      z.object({
        title: fieldValueSchema.nullable().describe("Analysis of the job title."),
        company: fieldValueSchema.nullable().describe("Analysis of the company name."),
        location: fieldValueSchema.nullable().describe("Analysis of the work location."),
        start_date: fieldValueSchema.nullable().describe("Analysis of the start date."),
        end_date: fieldValueSchema.nullable().describe("Analysis of the end date."),
        duration: fieldValueSchema.nullable().describe("Analysis of the stated or computed duration."),
        employment_type: fieldValueSchema.nullable().describe("Analysis of the employment type."),
        responsibilities: z.array(fieldValueSchema).default([]).describe("Per-bullet analysis of responsibilities."),
        technologies: z.array(fieldValueSchema).default([]).describe("Per-technology analysis of technologies mentioned."),
      }),
    )
    .nullable()
    .optional()
    .describe("Per-role field-level analysis."),
});

// Education
export const educationAnalysisSchema = z.object({
  chronology: z
    .object({
      date_inconsistencies: z.array(z.string()).default([]).describe("Inconsistent or ambiguous date formats in the education section."),
      missing_grad_dates: z.array(z.string()).default([]).describe("Institutions where graduation dates are absent."),
    })
    .default({ date_inconsistencies: [], missing_grad_dates: [] })
    .describe("Chronological integrity of education entries."),
  signals: z
    .object({ academic_strength: qualityLevel.optional().describe("Overall signal for academic pedigree and achievement.") })
    .default({})
    .describe("Qualitative signals from the education section."),
  coverage: z
    .object({
      missing_gpa_when_strong: z.boolean().nullable().optional().describe("True if GPA is strong (>3.5) but omitted — a missed opportunity."),
      missing_honors: z.boolean().nullable().optional().describe("True if honours or distinctions appear to be present but are not listed."),
    })
    .default({})
    .describe("Coverage gaps in education details."),
  degree_standardization_issues: z.array(z.string()).default([]).describe("Degree names that are non-standard or ambiguous and may confuse ATS systems."),
  coursework_relevance: qualityLevel.optional().describe("How relevant the listed coursework is to the target role."),
  gpa_recommendation: z
    .enum(["include", "omit", "optional", "unknown"])
    .nullable()
    .optional()
    .describe("Recommendation on whether to include GPA: 'include', 'omit', 'optional', or 'unknown'."),
  graduation_clarity: clarityLevel.optional().describe("How clearly graduation status and dates are communicated."),
  ats_flags: z.array(z.string()).default([]).describe("ATS-specific issues detected in the education section."),
  recommendations: z.array(recommendationItemSchema).default([]).describe("Actionable recommendations to improve the education section."),
  items: z
    .array(
      z.object({
        institution: fieldValueSchema.nullable().describe("Analysis of the institution name."),
        degree: fieldValueSchema.nullable().describe("Analysis of the degree."),
        field_of_study: fieldValueSchema.nullable().describe("Analysis of the field of study."),
        location: fieldValueSchema.nullable().describe("Analysis of the institution location."),
        start_date: fieldValueSchema.nullable().describe("Analysis of the start date."),
        end_date: fieldValueSchema.nullable().describe("Analysis of the end date."),
        gpa: fieldValueSchema.nullable().describe("Analysis of the GPA."),
        honors: z.array(fieldValueSchema).default([]).describe("Per-honour analysis."),
        relevant_coursework: z.array(fieldValueSchema).default([]).describe("Per-course relevance analysis."),
      }),
    )
    .nullable()
    .optional()
    .describe("Per-institution field-level analysis."),
});

// Skills
export const skillsAnalysisSchema = z.object({
  coverage: z
    .object({
      skills_used_not_listed: z.array(z.string()).default([]).describe("Skills evident from experience bullets that are not listed in the skills section."),
      skills_listed_not_used: z.array(z.string()).default([]).describe("Skills listed in the skills section that are not evidenced elsewhere in the CV."),
    })
    .default({ skills_used_not_listed: [], skills_listed_not_used: [] })
    .describe("Coverage gaps between the skills section and the rest of the CV."),
  distribution: z
    .object({
      technical_count: z.number().nullable().optional().describe("Total number of technical skills listed."),
      soft_count: z.number().nullable().optional().describe("Total number of soft skills listed."),
      category_balance: qualityLevel.optional().describe("Balance signal between technical and soft skills coverage."),
    })
    .default({})
    .describe("Distribution of skills across categories."),
  redundancy: z
    .object({ duplicate_skills: z.array(z.string()).default([]).describe("Skills that appear more than once, possibly under different names.") })
    .default({ duplicate_skills: [] })
    .describe("Redundancy analysis of the skills section."),
  taxonomy_completeness: qualityLevel.optional().describe("How completely the candidate has categorised their skills using standard taxonomy."),
  stack_coherence: qualityLevel.optional().describe("How coherent the overall technology stack is — whether listed skills logically fit together."),
  depth_signal: qualityLevel.optional().describe("Signal for depth of expertise — whether skills suggest mastery or surface familiarity."),
  missing_essentials: z.array(z.string()).default([]).describe("Skills considered essential for the target role that are entirely absent."),
  keyword_stuffing_risk: qualityLevel.optional().describe("Risk level that the skills section reads as keyword-stuffed rather than authentic."),
  ats_flags: z.array(z.string()).default([]).describe("ATS-specific issues detected in the skills section."),
  recommendations: z.array(recommendationItemSchema).default([]).describe("Actionable recommendations to improve the skills section."),
  items: z
    .object({
      technical_skills: z
        .object({
          programming_languages: z.array(fieldValueSchema).default([]).describe("Per-language analysis."),
          frameworks: z.array(fieldValueSchema).default([]).describe("Per-framework analysis."),
          databases: z.array(fieldValueSchema).default([]).describe("Per-database analysis."),
          tools: z.array(fieldValueSchema).default([]).describe("Per-tool analysis."),
          cloud_platforms: z.array(fieldValueSchema).default([]).describe("Per-platform analysis."),
          operating_systems: z.array(fieldValueSchema).default([]).describe("Per-OS analysis."),
          other_technical: z.array(fieldValueSchema).default([]).describe("Analysis of other technical skills."),
        })
        .nullable()
        .optional()
        .describe("Field-level analysis of technical skills."),
      soft_skills: z
        .object({
          leadership: z.array(fieldValueSchema).default([]).describe("Analysis of leadership skills."),
          communication: z.array(fieldValueSchema).default([]).describe("Analysis of communication skills."),
          problem_solving: z.array(fieldValueSchema).default([]).describe("Analysis of problem-solving skills."),
          teamwork: z.array(fieldValueSchema).default([]).describe("Analysis of teamwork skills."),
          other_soft_skills: z.array(fieldValueSchema).default([]).describe("Analysis of other soft skills."),
        })
        .nullable()
        .optional()
        .describe("Field-level analysis of soft skills."),
    })
    .nullable()
    .optional()
    .describe("Per-skill field-level analysis."),
});

// Projects
export const projectsAnalysisSchema = z.object({
  metrics: z
    .object({
      outcome_ratio: z.number().nullable().optional().describe("Ratio (0–1) of project descriptions that mention a concrete outcome or result."),
      quantified_bullets_ratio: z.number().nullable().optional().describe("Ratio (0–1) of project bullets that include quantified metrics."),
    })
    .default({})
    .describe("Quantitative writing quality metrics for the projects section."),
  coverage: z
    .object({
      missing_links: z.array(z.string()).default([]).describe("Projects that lack a URL to a repository, demo, or live site."),
      missing_technologies: z.array(z.string()).default([]).describe("Projects where no technologies are listed."),
    })
    .default({ missing_links: [], missing_technologies: [] })
    .describe("Coverage gaps in project details."),
  signals: z
    .object({ impact_evidence: qualityLevel.optional().describe("Signal for whether projects demonstrate measurable impact.") })
    .default({})
    .describe("Qualitative signals from the projects section."),
  purpose_clarity_score: z.number().nullable().describe("0–1 score for how clearly each project's purpose is communicated."),
  tech_depth_score: z.number().nullable().describe("0–1 score for the depth and specificity of technical detail in project descriptions."),
  relevance_to_target: z.number().nullable().describe("0–1 score for how relevant the listed projects are to the target role."),
  open_source_polish: z
    .object({
      missing_readme: z.array(z.string()).default([]).describe("Open-source projects that appear to lack a README."),
      missing_tests: z.array(z.string()).default([]).describe("Open-source projects that appear to lack tests."),
      missing_demo: z.array(z.string()).default([]).describe("Open-source projects that lack a demo link or screenshot."),
    })
    .default({ missing_readme: [], missing_tests: [], missing_demo: [] })
    .describe("Polish signals for open-source projects."),
  ats_flags: z.array(z.string()).default([]).describe("ATS-specific issues detected in the projects section."),
  recommendations: z.array(recommendationItemSchema).default([]).describe("Actionable recommendations to improve the projects section."),
  items: z
    .array(
      z.object({
        name: fieldValueSchema.nullable().describe("Analysis of the project name."),
        url: fieldValueSchema.nullable().describe("Analysis of the project URL."),
        role: fieldValueSchema.nullable().describe("Analysis of the candidate's role in the project."),
        start_date: fieldValueSchema.nullable().describe("Analysis of the project start date."),
        end_date: fieldValueSchema.nullable().describe("Analysis of the project end date."),
        team_size: fieldValueSchema.nullable().describe("Analysis of the stated team size."),
        technologies: z.array(fieldValueSchema).default([]).describe("Per-technology analysis."),
        features: z.array(fieldValueSchema).default([]).describe("Per-feature analysis."),
        quantified_metrics: z.array(fieldValueSchema).default([]).describe("Analysis of quantified metrics mentioned in project descriptions."),
      }),
    )
    .nullable()
    .optional()
    .describe("Per-project field-level analysis."),
});

// Certifications
export const certificationsAnalysisSchema = z.object({
  coverage: z
    .object({
      missing_dates: z.array(z.string()).default([]).describe("Certifications that are missing issue or expiry dates."),
      missing_issuer: z.array(z.string()).default([]).describe("Certifications that are missing the issuing organisation."),
    })
    .default({ missing_dates: [], missing_issuer: [] })
    .describe("Coverage gaps in certification details."),
  signals: z
    .object({
      currency_status: z
        .enum(["current", "mixed", "expired"])
        .nullable()
        .optional()
        .describe("Whether certifications are current, a mix, or all expired."),
      credibility_level: qualityLevel.optional().describe("Overall credibility signal of the certifications listed."),
    })
    .default({})
    .describe("Qualitative signals from the certifications section."),
  relevance_score: z.number().nullable().describe("0–1 score for how relevant the certifications are to the target role."),
  ats_flags: z.array(z.string()).default([]).describe("ATS-specific issues detected in the certifications section."),
  recommendations: z.array(recommendationItemSchema).default([]).describe("Actionable recommendations to improve the certifications section."),
  items: z
    .array(
      z.object({
        name: fieldValueSchema.nullable().describe("Analysis of the certification name."),
        issuer: fieldValueSchema.nullable().describe("Analysis of the issuing organisation."),
        issue_date: fieldValueSchema.nullable().describe("Analysis of the issue date."),
        expiry_date: fieldValueSchema.nullable().describe("Analysis of the expiry date."),
        credential_id: fieldValueSchema.nullable().describe("Analysis of the credential ID."),
        verification_url: fieldValueSchema.nullable().describe("Analysis of the verification URL."),
      }),
    )
    .nullable()
    .optional()
    .describe("Per-certification field-level analysis."),
});

// Achievements
export const achievementsAnalysisSchema = z.object({
  metrics: z
    .object({ quantified_ratio: z.number().nullable().optional().describe("Ratio (0–1) of achievements described with quantified impact.") })
    .default({})
    .describe("Quantitative metrics for the achievements section."),
  coverage: z
    .object({
      missing_dates: z.array(z.string()).default([]).describe("Achievements that are missing dates."),
      missing_issuer: z.array(z.string()).default([]).describe("Achievements that are missing the issuing body."),
    })
    .default({ missing_dates: [], missing_issuer: [] })
    .describe("Coverage gaps in achievement details."),
  leadership_signal: qualityLevel.optional().describe("Signal for leadership demonstrated through achievements."),
  community_impact: qualityLevel.optional().describe("Signal for community or social impact demonstrated through achievements."),
  credibility_signal: qualityLevel.optional().describe("Overall credibility signal of the achievements listed."),
  ats_flags: z.array(z.string()).default([]).describe("ATS-specific issues detected in the achievements section."),
  recommendations: z.array(recommendationItemSchema).default([]).describe("Actionable recommendations to improve the achievements section."),
  items: z
    .array(
      z.object({
        title: fieldValueSchema.nullable().describe("Analysis of the achievement title."),
        issuer: fieldValueSchema.nullable().describe("Analysis of the issuing organisation."),
        date: fieldValueSchema.nullable().describe("Analysis of the achievement date."),
        description: fieldValueSchema.nullable().describe("Analysis of the achievement description."),
      }),
    )
    .nullable()
    .optional()
    .describe("Per-achievement field-level analysis."),
});

// Languages
export const languagesAnalysisSchema = z.object({
  coverage: z
    .object({
      missing_proficiency: z.array(z.string()).default([]).describe("Languages listed without a proficiency level."),
      missing_certification: z.array(z.string()).default([]).describe("Languages where a formal certification might be expected but is absent."),
    })
    .default({ missing_proficiency: [], missing_certification: [] })
    .describe("Coverage gaps in language details."),
  relevance_score: z.number().nullable().describe("0–1 score for how relevant the listed languages are to the target role or region."),
  proficiency_clarity: qualityLevel.optional().describe("How clearly proficiency levels are communicated using standard frameworks."),
  redundancy_flags: z.array(z.string()).default([]).describe("Languages listed more than once or with conflicting proficiency levels."),
  ats_flags: z.array(z.string()).default([]).describe("ATS-specific issues detected in the languages section."),
  recommendations: z.array(recommendationItemSchema).default([]).describe("Actionable recommendations to improve the languages section."),
  items: z
    .array(
      z.object({
        language: fieldValueSchema.nullable().describe("Analysis of the language name."),
        proficiency: fieldValueSchema.nullable().describe("Analysis of the proficiency level."),
        certification: fieldValueSchema.nullable().describe("Analysis of the language certification."),
      }),
    )
    .nullable()
    .optional()
    .describe("Per-language field-level analysis."),
});

// Publications
export const publicationsAnalysisSchema = z.object({
  coverage: z
    .object({
      missing_venue: z.array(z.string()).default([]).describe("Publications missing the journal or conference venue."),
      missing_date: z.array(z.string()).default([]).describe("Publications missing a publication date."),
      missing_url_or_doi: z.array(z.string()).default([]).describe("Publications missing both a URL and a DOI."),
    })
    .default({ missing_venue: [], missing_date: [], missing_url_or_doi: [] })
    .describe("Coverage gaps in publication details."),
  credibility_signal: qualityLevel.optional().describe("Overall credibility signal of the publications listed."),
  relevance_score: z.number().nullable().describe("0–1 score for how relevant the publications are to the target role."),
  author_role_clarity: qualityLevel.optional().describe("How clearly the candidate's authorship role (lead, co-author, etc.) is stated."),
  ats_flags: z.array(z.string()).default([]).describe("ATS-specific issues detected in the publications section."),
  recommendations: z.array(recommendationItemSchema).default([]).describe("Actionable recommendations to improve the publications section."),
  items: z
    .array(
      z.object({
        title: fieldValueSchema.nullable().describe("Analysis of the publication title."),
        authors: z.array(fieldValueSchema).default([]).describe("Per-author analysis."),
        publication: fieldValueSchema.nullable().describe("Analysis of the venue name."),
        date: fieldValueSchema.nullable().describe("Analysis of the publication date."),
        url: fieldValueSchema.nullable().describe("Analysis of the publication URL."),
        doi: fieldValueSchema.nullable().describe("Analysis of the DOI."),
      }),
    )
    .nullable()
    .optional()
    .describe("Per-publication field-level analysis."),
});

// Volunteer
export const volunteerAnalysisSchema = z.object({
  chronology: z
    .object({
      missing_dates: z.array(z.string()).default([]).describe("Volunteer entries missing start or end dates."),
      date_inconsistencies: z.array(z.string()).default([]).describe("Inconsistent or ambiguous date formats in the volunteer section."),
    })
    .default({ missing_dates: [], date_inconsistencies: [] })
    .describe("Chronological integrity of volunteer experience."),
  impact_signal: qualityLevel.optional().describe("Signal for whether volunteer work demonstrates measurable impact."),
  leadership_signal: qualityLevel.optional().describe("Signal for leadership demonstrated through volunteer roles."),
  relevance_score: z.number().nullable().describe("0–1 score for how relevant the volunteer experience is to the target role."),
  ats_flags: z.array(z.string()).default([]).describe("ATS-specific issues detected in the volunteer section."),
  recommendations: z.array(recommendationItemSchema).default([]).describe("Actionable recommendations to improve the volunteer section."),
  items: z
    .array(
      z.object({
        organization: fieldValueSchema.nullable().describe("Analysis of the organisation name."),
        role: fieldValueSchema.nullable().describe("Analysis of the volunteer role."),
        location: fieldValueSchema.nullable().describe("Analysis of the location."),
        start_date: fieldValueSchema.nullable().describe("Analysis of the start date."),
        end_date: fieldValueSchema.nullable().describe("Analysis of the end date."),
        description: z.array(fieldValueSchema).default([]).describe("Per-bullet analysis of volunteer activities."),
      }),
    )
    .nullable()
    .optional()
    .describe("Per-organisation field-level analysis."),
});

// References
export const referencesAnalysisSchema = z.object({
  completeness_score: z.number().nullable().describe("0–1 score reflecting how complete each reference entry is."),
  consent_risk: qualityLevel.optional().describe("Risk that references were listed without the referee's consent."),
  formatting_issues: z.array(z.string()).default([]).describe("Formatting problems detected in the references section."),
  ats_flags: z.array(z.string()).default([]).describe("ATS-specific issues detected in the references section."),
  recommendations: z.array(recommendationItemSchema).default([]).describe("Actionable recommendations to improve the references section."),
  items: z
    .array(
      z.object({
        name: fieldValueSchema.nullable().describe("Analysis of the reference's name."),
        title: fieldValueSchema.nullable().describe("Analysis of the reference's job title."),
        company: fieldValueSchema.nullable().describe("Analysis of the reference's company."),
        email: fieldValueSchema.nullable().describe("Analysis of the reference's email."),
        phone: fieldValueSchema.nullable().describe("Analysis of the reference's phone."),
        relationship: fieldValueSchema.nullable().describe("Analysis of the stated relationship to the reference."),
      }),
    )
    .nullable()
    .optional()
    .describe("Per-reference field-level analysis."),
});

// ---------------------------------------------------------------------------
// Overall + Bundle + Result
// ---------------------------------------------------------------------------

export const cvAnalysisOverallSchema = z.object({
  score: z.number().nullable().describe("Overall CV quality score from 0–100."),
  readability_grade: z.number().nullable().describe("Flesch-Kincaid or equivalent readability grade level."),
  impact_density: z.number().nullable().describe("0–1 score for the overall density of impactful, achievement-oriented language across the entire CV."),
  quantified_bullets_ratio: z.number().nullable().describe("Ratio (0–1) of all bullet points across the CV that include quantified achievements."),
  action_verb_diversity: z.number().nullable().describe("0–1 score for the variety of strong action verbs used across the entire CV."),
  redundant_bullets_count: z.number().nullable().describe("Number of bullet points that are redundant or near-duplicate."),
  section_coverage: z.record(z.string(), z.boolean()).optional().describe("Map of section name to boolean indicating whether that section is present in the CV."),
});

export const cvAnalysisBundleSchema = z.object({
  overall: cvAnalysisOverallSchema.nullable().describe("Aggregate scores and metrics across the entire CV."),
  contact: contactAnalysisSchema.nullable().describe("Analysis of the contact information section."),
  summary: summaryAnalysisSchema.nullable().describe("Analysis of the professional summary section."),
  experience: experienceAnalysisSchema.nullable().describe("Analysis of the work experience section."),
  education: educationAnalysisSchema.nullable().describe("Analysis of the education section."),
  skills: skillsAnalysisSchema.nullable().describe("Analysis of the skills section."),
  projects: projectsAnalysisSchema.nullable().describe("Analysis of the projects section."),
  certifications: certificationsAnalysisSchema.nullable().describe("Analysis of the certifications section."),
  achievements: achievementsAnalysisSchema.nullable().describe("Analysis of the achievements section."),
  languages: languagesAnalysisSchema.nullable().describe("Analysis of the languages section."),
  publications: publicationsAnalysisSchema.nullable().describe("Analysis of the publications section."),
  volunteer: volunteerAnalysisSchema.nullable().describe("Analysis of the volunteer experience section."),
  references: referencesAnalysisSchema.nullable().describe("Analysis of the references section."),
  metadata: z.record(z.string(), z.unknown()).default({}).describe("Arbitrary metadata attached to this analysis run (e.g. model version, timestamps)."),
});

export const cvAnalysisResultSchema = z.object({
  cv_data: cvModelSchema.describe("Structured data extracted from the CV."),
  analysis: cvAnalysisBundleSchema.describe("Full analysis bundle with per-section scores and recommendations."),
  progress: z
    .object({
      stage: z.string().describe("Current processing stage name."),
      progress: z.number().describe("Overall progress as a value from 0–100."),
      message: z.string().describe("Human-readable status message for this stage."),
      completed_sections: z.array(z.string()).default([]).describe("Names of analysis sections that have completed successfully."),
      completed_count: z.number().optional().describe("Number of sections completed so far."),
      failed_sections: z.array(z.string()).default([]).describe("Names of analysis sections that failed."),
      total_sections: z.number().optional().describe("Total number of sections to be analysed."),
    })
    .nullable()
    .optional()
    .describe("Progress state for streaming or incremental analysis updates."),
});

// ---------------------------------------------------------------------------
// Workflow input / step schemas
// ---------------------------------------------------------------------------

export const cvWorkflowInputSchema = z.object({
  sessionId: z.string().describe("Unique session ID for this CV analysis run."),
  fileKey: z.string().describe("Storage key or path of the uploaded CV file."),
  organizationId: z.string().describe("ID of the organisation initiating the analysis."),
  userId: z.string().describe("ID of the user who uploaded the CV."),
  targetRole: z.string().optional().describe("The job title or role the candidate is targeting. Used to tailor analysis and recommendations."),
  targetFocus: z.string().optional().describe("Additional focus areas or context for the analysis (e.g. 'emphasise leadership')."),
  atsOptimization: z.boolean().optional().describe("When true, analysis is tuned to flag ATS-specific issues more aggressively."),
  simpleReadingMode: z.boolean().optional().describe("When true, output language is simplified for non-expert readers."),
});

export const cvWithPdfTextSchema = cvWorkflowInputSchema.extend({
  pdfText: z.string().describe("Raw text extracted from the CV PDF."),
});

export const cvWithExtractedDataSchema = cvWithPdfTextSchema.extend({
  cvData: cvModelSchema.describe("Structured CV data parsed from the raw PDF text."),
  availableSections: z.array(z.string()).describe("List of section names detected in this CV that will be analysed."),
});

export const cvWithAnalysisSchema = cvWithExtractedDataSchema.extend({
  analysisBundle: cvAnalysisBundleSchema.describe("Completed analysis bundle for all detected sections."),
  overallScore: z.number().describe("Overall CV quality score from 0–100."),
});

// ---------------------------------------------------------------------------
// TypeScript types
// ---------------------------------------------------------------------------

export type CvWorkflowInput = z.infer<typeof cvWorkflowInputSchema>;
export type CvWithPdfText = z.infer<typeof cvWithPdfTextSchema>;
export type CvWithExtractedData = z.infer<typeof cvWithExtractedDataSchema>;
export type CvWithAnalysis = z.infer<typeof cvWithAnalysisSchema>;
export type CvAnalysisResult = z.infer<typeof cvAnalysisResultSchema>;
export type CvAnalysisBundle = z.infer<typeof cvAnalysisBundleSchema>;
export type CvModel = z.infer<typeof cvModelSchema>;
