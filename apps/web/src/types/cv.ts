import { z } from "zod";

// ===== ANALYSIS STATUS & PROGRESS =====

export const AnalysisStatusSchema = z.enum([
  "pending",
  "processing",
  "completed",
  "error",
]);
export type AnalysisStatus = z.infer<typeof AnalysisStatusSchema>;

export const ProgressStageSchema = z.enum([
  "initializing",
  "extracting_pdf",
  "extracting_sections",
  "analyzing_sections",
  "aggregating_results",
  "completed",
  "error",
]);
export type ProgressStage = z.infer<typeof ProgressStageSchema>;

// ===== FIELD VALUE =====

export const FieldValueSchema = z.object({
  original: z.string().nullable(),
  recommended: z.string().nullable(),
  issues: z.array(z.string()),
  strengths: z.array(z.string()),
});
export type FieldValue = z.infer<typeof FieldValueSchema>;

// ===== CV DATA SCHEMAS =====

export const ContactInformationSchema = z.object({
  full_name: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  address: z.string().nullable(),
  city: z.string().nullable(),
  state: z.string().nullable(),
  country: z.string().nullable(),
  postal_code: z.string().nullable(),
  linkedin_url: z.string().nullable(),
  github_url: z.string().nullable(),
  portfolio_url: z.string().nullable(),
  other_urls: z.array(z.string()),
});
export type ContactInformation = z.infer<typeof ContactInformationSchema>;

export const ProfessionalSummarySchema = z.object({
  summary_text: z.string().nullable(),
  key_highlights: z.array(z.string()),
});
export type ProfessionalSummary = z.infer<typeof ProfessionalSummarySchema>;

export const WorkExperienceSchema = z.object({
  title: z.string().nullable(),
  company: z.string().nullable(),
  location: z.string().nullable(),
  start_date: z.string().nullable(),
  end_date: z.string().nullable(),
  duration: z.string().nullable(),
  employment_type: z.string().nullable(),
  responsibilities: z.array(z.string()),
  technologies: z.array(z.string()),
});
export type WorkExperience = z.infer<typeof WorkExperienceSchema>;

export const EducationSchema = z.object({
  institution: z.string().nullable(),
  degree: z.string().nullable(),
  field_of_study: z.string().nullable(),
  location: z.string().nullable(),
  start_date: z.string().nullable(),
  end_date: z.string().nullable(),
  gpa: z.string().nullable(),
  honors: z.array(z.string()),
  relevant_coursework: z.array(z.string()),
});
export type Education = z.infer<typeof EducationSchema>;

export const TechnicalSkillsSchema = z.object({
  programming_languages: z.array(z.string()),
  frameworks: z.array(z.string()),
  databases: z.array(z.string()),
  tools: z.array(z.string()),
  cloud_platforms: z.array(z.string()),
  operating_systems: z.array(z.string()),
  other_technical: z.array(z.string()),
});
export type TechnicalSkills = z.infer<typeof TechnicalSkillsSchema>;

export const SoftSkillsSchema = z.object({
  leadership: z.array(z.string()),
  communication: z.array(z.string()),
  problem_solving: z.array(z.string()),
  teamwork: z.array(z.string()),
  other_soft_skills: z.array(z.string()),
});
export type SoftSkills = z.infer<typeof SoftSkillsSchema>;

export const ProjectSchema = z.object({
  name: z.string().nullable(),
  technologies: z.array(z.string()),
  url: z.string().nullable(),
  start_date: z.string().nullable(),
  end_date: z.string().nullable(),
  team_size: z.string().nullable(),
  role: z.string().nullable(),
  features: z.array(z.string()),
});
export type Project = z.infer<typeof ProjectSchema>;

export const CertificationSchema = z.object({
  name: z.string().nullable(),
  issuer: z.string().nullable(),
  issue_date: z.string().nullable(),
  expiry_date: z.string().nullable(),
  credential_id: z.string().nullable(),
  verification_url: z.string().nullable(),
});
export type Certification = z.infer<typeof CertificationSchema>;

export const LanguageSchema = z.object({
  language: z.string().nullable(),
  proficiency: z.string().nullable(),
  certification: z.string().nullable(),
});
export type Language = z.infer<typeof LanguageSchema>;

export const AchievementSchema = z.object({
  title: z.string().nullable(),
  issuer: z.string().nullable(),
  date: z.string().nullable(),
  description: z.string().nullable(),
});
export type Achievement = z.infer<typeof AchievementSchema>;

export const PublicationSchema = z.object({
  title: z.string().nullable(),
  authors: z.array(z.string()),
  publication: z.string().nullable(),
  date: z.string().nullable(),
  url: z.string().nullable(),
  doi: z.string().nullable(),
});
export type Publication = z.infer<typeof PublicationSchema>;

export const VolunteerExperienceSchema = z.object({
  organization: z.string().nullable(),
  role: z.string().nullable(),
  location: z.string().nullable(),
  start_date: z.string().nullable(),
  end_date: z.string().nullable(),
  description: z.array(z.string()),
});
export type VolunteerExperience = z.infer<typeof VolunteerExperienceSchema>;

export const ReferenceSchema = z.object({
  name: z.string().nullable(),
  title: z.string().nullable(),
  company: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  relationship: z.string().nullable(),
});
export type Reference = z.infer<typeof ReferenceSchema>;

export const AdditionalSectionSchema = z.object({
  section_name: z.string().nullable(),
  content: z.string().nullable(),
  structured_items: z.array(
    z.object({
      name: z.string().nullable(),
      summary: z.string().nullable(),
    })
  ),
});
export type AdditionalSection = z.infer<typeof AdditionalSectionSchema>;

export const CVDataSchema = z.object({
  contact_information: ContactInformationSchema.nullable(),
  professional_summary: ProfessionalSummarySchema.nullable(),
  work_experience: z.array(WorkExperienceSchema).nullable(),
  education: z.array(EducationSchema).nullable(),
  technical_skills: TechnicalSkillsSchema.nullable(),
  soft_skills: SoftSkillsSchema.nullable(),
  projects: z.array(ProjectSchema).nullable(),
  certifications: z.array(CertificationSchema).nullable(),
  languages: z.array(LanguageSchema).nullable(),
  achievements: z.array(AchievementSchema).nullable(),
  publications: z.array(PublicationSchema).nullable(),
  volunteer_experience: z.array(VolunteerExperienceSchema).nullable(),
  references: z.array(ReferenceSchema).nullable(),
  additional_sections: z.array(AdditionalSectionSchema).nullable(),
});
export type CVData = z.infer<typeof CVDataSchema>;

// ===== ANALYSIS SCHEMAS =====

const QualityLevelSchema = z.enum(["low", "medium", "high"]);
const ClarityLevelSchema = z.enum(["clear", "partial", "missing"]);
const RecommendationImpactSchema = z.enum(["low", "medium", "high"]);
const RecommendationEffortSchema = z.enum(["low", "medium", "high"]);
const RecommendationPrioritySchema = z.enum([
  "low",
  "medium",
  "high",
  "critical",
]);

export const RecommendationItemSchema = z.object({
  title: z.string(),
  action: z.string(),
  rationale: z.string(),
  impact: RecommendationImpactSchema.nullish(),
  effort: RecommendationEffortSchema.nullish(),
  priority: RecommendationPrioritySchema.nullish(),
  evidence: z.array(z.string()),
  example_fix: z.string().nullish(),
});
export type RecommendationItem = z.infer<typeof RecommendationItemSchema>;

const ContactItemsSchema = z
  .object({
    full_name: FieldValueSchema.nullable(),
    email: FieldValueSchema.nullable(),
    phone: FieldValueSchema.nullable(),
    address: FieldValueSchema.nullable(),
    city: FieldValueSchema.nullable(),
    state: FieldValueSchema.nullable(),
    country: FieldValueSchema.nullable(),
    postal_code: FieldValueSchema.nullable(),
    linkedin_url: FieldValueSchema.nullable(),
    github_url: FieldValueSchema.nullable(),
    portfolio_url: FieldValueSchema.nullable(),
    other_urls: z.array(FieldValueSchema),
  })
  .nullable();

const SummaryItemsSchema = z
  .object({
    summary_text: FieldValueSchema.nullable(),
    key_highlights: z.array(FieldValueSchema),
  })
  .nullable();

const ExperienceItemsSchema = z.array(
  z.object({
    title: FieldValueSchema.nullable(),
    company: FieldValueSchema.nullable(),
    location: FieldValueSchema.nullable(),
    start_date: FieldValueSchema.nullable(),
    end_date: FieldValueSchema.nullable(),
    duration: FieldValueSchema.nullable(),
    employment_type: FieldValueSchema.nullable(),
    responsibilities: z.array(FieldValueSchema),
    technologies: z.array(FieldValueSchema),
  })
);

const EducationItemsSchema = z.array(
  z.object({
    institution: FieldValueSchema.nullable(),
    degree: FieldValueSchema.nullable(),
    field_of_study: FieldValueSchema.nullable(),
    location: FieldValueSchema.nullable(),
    start_date: FieldValueSchema.nullable(),
    end_date: FieldValueSchema.nullable(),
    gpa: FieldValueSchema.nullable(),
    honors: z.array(FieldValueSchema),
    relevant_coursework: z.array(FieldValueSchema),
  })
);

const TechnicalSkillsItemsSchema = z.object({
  programming_languages: z.array(FieldValueSchema),
  frameworks: z.array(FieldValueSchema),
  databases: z.array(FieldValueSchema),
  tools: z.array(FieldValueSchema),
  cloud_platforms: z.array(FieldValueSchema),
  operating_systems: z.array(FieldValueSchema),
  other_technical: z.array(FieldValueSchema),
});

const SoftSkillsItemsSchema = z.object({
  leadership: z.array(FieldValueSchema),
  communication: z.array(FieldValueSchema),
  problem_solving: z.array(FieldValueSchema),
  teamwork: z.array(FieldValueSchema),
  other_soft_skills: z.array(FieldValueSchema),
});

const SkillsItemsSchema = z
  .object({
    technical_skills: TechnicalSkillsItemsSchema.nullable(),
    soft_skills: SoftSkillsItemsSchema.nullable(),
  })
  .nullable();

const ProjectsItemsSchema = z.array(
  z.object({
    name: FieldValueSchema.nullable(),
    url: FieldValueSchema.nullable(),
    role: FieldValueSchema.nullable(),
    start_date: FieldValueSchema.nullable(),
    end_date: FieldValueSchema.nullable(),
    team_size: FieldValueSchema.nullable(),
    technologies: z.array(FieldValueSchema),
    features: z.array(FieldValueSchema),
    quantified_metrics: z.array(FieldValueSchema),
  })
);

const CertificationsItemsSchema = z.array(
  z.object({
    name: FieldValueSchema.nullable(),
    issuer: FieldValueSchema.nullable(),
    issue_date: FieldValueSchema.nullable(),
    expiry_date: FieldValueSchema.nullable(),
    credential_id: FieldValueSchema.nullable(),
    verification_url: FieldValueSchema.nullable(),
  })
);

const AchievementsItemsSchema = z.array(
  z.object({
    title: FieldValueSchema.nullable(),
    issuer: FieldValueSchema.nullable(),
    date: FieldValueSchema.nullable(),
    description: FieldValueSchema.nullable(),
  })
);

const LanguagesItemsSchema = z.array(
  z.object({
    language: FieldValueSchema.nullable(),
    proficiency: FieldValueSchema.nullable(),
    certification: FieldValueSchema.nullable(),
  })
);

const PublicationsItemsSchema = z.array(
  z.object({
    title: FieldValueSchema.nullable(),
    authors: z.array(FieldValueSchema),
    publication: FieldValueSchema.nullable(),
    date: FieldValueSchema.nullable(),
    url: FieldValueSchema.nullable(),
    doi: FieldValueSchema.nullable(),
  })
);

const VolunteerItemsSchema = z.array(
  z.object({
    organization: FieldValueSchema.nullable(),
    role: FieldValueSchema.nullable(),
    location: FieldValueSchema.nullable(),
    start_date: FieldValueSchema.nullable(),
    end_date: FieldValueSchema.nullable(),
    description: z.array(FieldValueSchema),
  })
);

const ReferencesItemsSchema = z.array(
  z.object({
    name: FieldValueSchema.nullable(),
    title: FieldValueSchema.nullable(),
    company: FieldValueSchema.nullable(),
    email: FieldValueSchema.nullable(),
    phone: FieldValueSchema.nullable(),
    relationship: FieldValueSchema.nullable(),
  })
);

const AdditionalSectionsItemsSchema = z.array(
  z.object({
    section_name: FieldValueSchema.nullable(),
    content: FieldValueSchema.nullable(),
    structured_items: z.array(
      z.object({
        name: FieldValueSchema.nullable(),
        summary: FieldValueSchema.nullable(),
      })
    ),
  })
);

export const CVAnalysisOverallSchema = z.object({
  score: z.number().nullable(),
  bullet_quality_score: z.number().nullable().optional(),
  role_alignment_score: z.number().nullable().optional(),
  readability_grade: z.number().nullable(),
  impact_density: z.number().nullable(),
  quantified_bullets_ratio: z.number().nullable(),
  action_verb_diversity: z.number().nullable(),
  redundant_bullets_count: z.number().nullable(),
});
export type CVAnalysisOverall = z.infer<typeof CVAnalysisOverallSchema>;

export const ContactAnalysisSchema = z.object({
  completeness_score: z.number().nullable(),
  formatting_score: z.number().nullable(),
  link_health: z.object({
    invalid_urls: z.array(z.string()),
    missing_scheme: z.array(z.string()),
  }),
  email_health: z.object({
    deliverability: z.enum(["strong", "ok", "risky", "unknown"]).nullable(),
    issues: z.array(z.string()),
  }),
  phone_health: z.object({
    status: z
      .enum(["clean", "needs_formatting", "missing", "unknown"])
      .nullable(),
    region_guess: z.string().nullable(),
    issues: z.array(z.string()),
  }),
  location_clarity: z.object({
    granularity: ClarityLevelSchema.nullable(),
    relocation_remote_clarity: z.enum(["clear", "unclear", "missing"]).nullable(),
    issues: z.array(z.string()),
  }),
  link_presence: z.object({
    notes: z.array(z.string()),
  }),
  ats_flags: z.array(z.string()),
  recommendations: z.array(RecommendationItemSchema),
  items: ContactItemsSchema,
});
export type ContactAnalysis = z.infer<typeof ContactAnalysisSchema>;

export const SummaryAnalysisSchema = z.object({
  length_words: z.number().nullable(),
  impact_density: z.number().nullable(),
  keyword_alignment: z.number().nullable(),
  clarity_score: z.number().nullable(),
  role_target_alignment: z.number().nullable(),
  value_proposition_clarity: z.number().nullable(),
  specificity_score: z.number().nullable(),
  focus_statement_present: z.boolean().nullable(),
  keyword_stuffing_risk: QualityLevelSchema.nullable(),
  ats_flags: z.array(z.string()),
  recommendations: z.array(RecommendationItemSchema),
  items: SummaryItemsSchema,
});
export type SummaryAnalysis = z.infer<typeof SummaryAnalysisSchema>;

export const ExperienceAnalysisSchema = z.object({
  chronology: z.object({
    gaps: z.array(z.string()),
    overlaps: z.array(z.string()),
    date_inconsistencies: z.array(z.string()),
  }),
  metrics: z.object({
    quantified_bullets_ratio: z.number().nullable(),
    action_verb_diversity: z.number().nullable(),
    avg_bullet_length: z.number().nullable(),
    passive_voice_ratio: z.number().nullable(),
  }),
  signals: z.object({
    role_progression: z.enum(["low", "medium", "high"]).nullable(),
    leadership_evidence: z.enum(["low", "medium", "high"]).nullable(),
    ownership_evidence: z.enum(["low", "medium", "high"]).nullable(),
  }),
  alignment: z.object({
    target_role_alignment: z.number().nullable(),
    missing_role_keywords: z.array(z.string()),
  }),
  scope_signal: z.object({
    clarity: QualityLevelSchema.nullable(),
    missing_scope_elements: z.array(z.string()),
    evidence: z.array(z.string()),
  }),
  quality: z.object({
    tense_consistency: z.enum(["consistent", "mixed", "unknown"]).nullable(),
    bullet_quality_flags: z.array(z.string()),
    tool_specificity_score: z.number().nullable(),
  }),
  ats_flags: z.array(z.string()),
  recommendations: z.array(RecommendationItemSchema),
  items: ExperienceItemsSchema.nullable(),
});
export type ExperienceAnalysis = z.infer<typeof ExperienceAnalysisSchema>;

export const EducationAnalysisSchema = z.object({
  chronology: z.object({
    date_inconsistencies: z.array(z.string()),
    missing_grad_dates: z.array(z.string()),
  }),
  signals: z.object({
    academic_strength: z.enum(["low", "medium", "high"]).nullable(),
  }),
  coverage: z.object({
    missing_gpa_when_strong: z.boolean().nullable(),
    missing_honors: z.boolean().nullable(),
  }),
  degree_standardization_issues: z.array(z.string()),
  coursework_relevance: QualityLevelSchema.nullable(),
  gpa_recommendation: z.enum(["include", "omit", "optional", "unknown"]).nullable(),
  graduation_clarity: ClarityLevelSchema.nullable(),
  ats_flags: z.array(z.string()),
  recommendations: z.array(RecommendationItemSchema),
  items: EducationItemsSchema.nullable(),
});
export type EducationAnalysis = z.infer<typeof EducationAnalysisSchema>;

export const SkillsAnalysisSchema = z.object({
  coverage: z.object({
    skills_used_not_listed: z.array(z.string()),
    skills_listed_not_used: z.array(z.string()),
  }),
  distribution: z.object({
    technical_count: z.number().nullable(),
    soft_count: z.number().nullable(),
    category_balance: z.enum(["low", "medium", "high"]).nullable(),
  }),
  redundancy: z.object({
    duplicate_skills: z.array(z.string()),
  }),
  taxonomy_completeness: QualityLevelSchema.nullable(),
  stack_coherence: QualityLevelSchema.nullable(),
  depth_signal: QualityLevelSchema.nullable(),
  missing_essentials: z.array(z.string()),
  keyword_stuffing_risk: QualityLevelSchema.nullable(),
  ats_flags: z.array(z.string()),
  recommendations: z.array(RecommendationItemSchema),
  items: SkillsItemsSchema,
});
export type SkillsAnalysis = z.infer<typeof SkillsAnalysisSchema>;

export const ProjectsAnalysisSchema = z.object({
  metrics: z.object({
    outcome_ratio: z.number().nullable(),
    quantified_bullets_ratio: z.number().nullable(),
  }),
  coverage: z.object({
    missing_links: z.array(z.string()),
    missing_technologies: z.array(z.string()),
  }),
  signals: z.object({
    impact_evidence: z.enum(["low", "medium", "high"]).nullable(),
  }),
  purpose_clarity_score: z.number().nullable(),
  tech_depth_score: z.number().nullable(),
  relevance_to_target: z.number().nullable(),
  open_source_polish: z.object({
    missing_readme: z.array(z.string()),
    missing_tests: z.array(z.string()),
    missing_demo: z.array(z.string()),
  }),
  ats_flags: z.array(z.string()),
  recommendations: z.array(RecommendationItemSchema),
  items: ProjectsItemsSchema.nullable(),
});
export type ProjectsAnalysis = z.infer<typeof ProjectsAnalysisSchema>;

export const CertificationsAnalysisSchema = z.object({
  coverage: z.object({
    missing_dates: z.array(z.string()),
    missing_issuer: z.array(z.string()),
  }),
  signals: z.object({
    currency_status: z.enum(["current", "mixed", "expired"]).nullable(),
    credibility_level: z.enum(["low", "medium", "high"]).nullable(),
  }),
  relevance_score: z.number().nullable(),
  ats_flags: z.array(z.string()),
  recommendations: z.array(RecommendationItemSchema),
  items: CertificationsItemsSchema.nullable(),
});
export type CertificationsAnalysis = z.infer<typeof CertificationsAnalysisSchema>;

export const AchievementsAnalysisSchema = z.object({
  metrics: z.object({
    quantified_ratio: z.number().nullable(),
  }),
  coverage: z.object({
    missing_dates: z.array(z.string()),
    missing_issuer: z.array(z.string()),
  }),
  leadership_signal: QualityLevelSchema.nullable(),
  community_impact: QualityLevelSchema.nullable(),
  credibility_signal: QualityLevelSchema.nullable(),
  ats_flags: z.array(z.string()),
  recommendations: z.array(RecommendationItemSchema),
  items: AchievementsItemsSchema.nullable(),
});
export type AchievementsAnalysis = z.infer<typeof AchievementsAnalysisSchema>;

export const LanguagesAnalysisSchema = z.object({
  coverage: z.object({
    missing_proficiency: z.array(z.string()),
    missing_certification: z.array(z.string()),
  }),
  relevance_score: z.number().nullable(),
  proficiency_clarity: QualityLevelSchema.nullable(),
  redundancy_flags: z.array(z.string()),
  ats_flags: z.array(z.string()),
  recommendations: z.array(RecommendationItemSchema),
  items: LanguagesItemsSchema.nullable(),
});
export type LanguagesAnalysis = z.infer<typeof LanguagesAnalysisSchema>;

export const PublicationsAnalysisSchema = z.object({
  coverage: z.object({
    missing_venue: z.array(z.string()),
    missing_date: z.array(z.string()),
    missing_url_or_doi: z.array(z.string()),
  }),
  credibility_signal: QualityLevelSchema.nullable(),
  relevance_score: z.number().nullable(),
  author_role_clarity: QualityLevelSchema.nullable(),
  ats_flags: z.array(z.string()),
  recommendations: z.array(RecommendationItemSchema),
  items: PublicationsItemsSchema.nullable(),
});
export type PublicationsAnalysis = z.infer<typeof PublicationsAnalysisSchema>;

export const VolunteerAnalysisSchema = z.object({
  chronology: z.object({
    missing_dates: z.array(z.string()),
    date_inconsistencies: z.array(z.string()),
  }),
  impact_signal: QualityLevelSchema.nullable(),
  leadership_signal: QualityLevelSchema.nullable(),
  relevance_score: z.number().nullable(),
  ats_flags: z.array(z.string()),
  recommendations: z.array(RecommendationItemSchema),
  items: VolunteerItemsSchema.nullable(),
});
export type VolunteerAnalysis = z.infer<typeof VolunteerAnalysisSchema>;

export const ReferencesAnalysisSchema = z.object({
  completeness_score: z.number().nullable(),
  consent_risk: QualityLevelSchema.nullable(),
  formatting_issues: z.array(z.string()),
  ats_flags: z.array(z.string()),
  recommendations: z.array(RecommendationItemSchema),
  items: ReferencesItemsSchema.nullable(),
});
export type ReferencesAnalysis = z.infer<typeof ReferencesAnalysisSchema>;

export const AdditionalSectionsAnalysisSchema = z.object({
  items: AdditionalSectionsItemsSchema.nullable(),
});
export type AdditionalSectionsAnalysis = z.infer<
  typeof AdditionalSectionsAnalysisSchema
>;

export const CVAnalysisBundleSchema = z.object({
  overall: CVAnalysisOverallSchema.nullable(),
  contact: ContactAnalysisSchema.nullable(),
  summary: SummaryAnalysisSchema.nullable(),
  experience: ExperienceAnalysisSchema.nullable(),
  education: EducationAnalysisSchema.nullable(),
  skills: SkillsAnalysisSchema.nullable(),
  projects: ProjectsAnalysisSchema.nullable(),
  certifications: CertificationsAnalysisSchema.nullable(),
  achievements: AchievementsAnalysisSchema.nullable(),
  languages: LanguagesAnalysisSchema.nullable(),
  publications: PublicationsAnalysisSchema.nullable(),
  volunteer: VolunteerAnalysisSchema.nullable(),
  references: ReferencesAnalysisSchema.nullable(),
  additional_sections: AdditionalSectionsAnalysisSchema.nullable(),
  metadata: z.record(z.any()),
});
export type CVAnalysisBundle = z.infer<typeof CVAnalysisBundleSchema>;

export const ProgressSchema = z.object({
  stage: z.string(),
  progress: z.number(),
  message: z.string(),
  total_sections: z.number().optional(),
  completed_sections: z.array(z.string()).optional(),
  completed_count: z.number().optional(),
  failed_sections: z.array(z.string()).optional(),
});
export type Progress = z.infer<typeof ProgressSchema>;

export const CVAnalysisResponseSchema = z.object({
  cv_data: CVDataSchema,
  analysis: CVAnalysisBundleSchema,
  progress: ProgressSchema.nullable(),
});
export type CVAnalysisResponse = z.infer<typeof CVAnalysisResponseSchema>;

export const PartialCVAnalysisResponseSchema = CVAnalysisResponseSchema.partial();
export type PartialCVAnalysisResponse = z.infer<
  typeof PartialCVAnalysisResponseSchema
>;

// ===== UPLOAD / FILES =====

export const UploadStateSchema = z.enum([
  "idle",
  "uploading",
  "uploaded",
  "processing",
  "completed",
  "error",
]);
export type UploadState = z.infer<typeof UploadStateSchema>;

export const CVFileSchema = z.object({
  file: z.instanceof(File),
  url: z.string(),
  name: z.string(),
  size: z.number(),
  type: z.string(),
});
export type CVFile = z.infer<typeof CVFileSchema>;

// ===== SESSION / API TYPES =====

export const CVAnalysisSessionFrontendSchema = z.object({
  id: z.string().nullable(),
  file: CVFileSchema.nullable(),
  uploadState: UploadStateSchema,
  analysisData: PartialCVAnalysisResponseSchema.nullable(),
  error: z.string().nullable(),
  createdAt: z.date().nullable(),
  completedAt: z.date().nullable(),
});
export type CVAnalysisSessionFrontend = z.infer<
  typeof CVAnalysisSessionFrontendSchema
>;

export const CVUploadRequestSchema = z.object({
  file: z.instanceof(File),
});
export type CVUploadRequest = z.infer<typeof CVUploadRequestSchema>;

export const CVAnalyzeRequestSchema = z.object({
  fileUrl: z.string(),
  fileName: z.string(),
  userId: z.string().nullable(),
});
export type CVAnalyzeRequest = z.infer<typeof CVAnalyzeRequestSchema>;

// ===== HISTORY & ANALYTICS =====

export const CVHistoryEntrySchema = z.object({
  id: z.string(),
  fileName: z.string(),
  uploadedAt: z.date(),
  overallScore: z.number(),
  status: z.enum(["completed", "processing", "error"]),
  summary: z.string().nullable(),
});
export type CVHistoryEntry = z.infer<typeof CVHistoryEntrySchema>;

export const ScoreHistorySchema = z.object({
  date: z.string(),
  score: z.number(),
  sections: z.record(z.any(), z.any()),
});
export type ScoreHistory = z.infer<typeof ScoreHistorySchema>;

// ===== API ERROR =====

export class CVAPIError extends Error {
  status: number;
  data?: Record<string, unknown>;

  constructor(status: number, message: string, data?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export interface FileUploadOptions {
  maxSize: number | null;
  allowedTypes: string[] | null;
}

export interface CVAnalysisSessionWithData {
  id: string;
  file_name: string;
  file_size: number;
  status: "pending" | "processing" | "completed" | "error";
  created_at: string;
  updated_at: string;
  completed_at: string | null;
  analysis: {
    created_at: string;
    overall_score: number | null;
    updated_at: string;
    progress_stage: ProgressStage | null;
    progress_percent: number | null;
    analysis_data: CVAnalysisResponse | null;
  } | null;
}
