export interface CvContactLink {
  label: string;
  url: string;
  text: string;
}

export interface CvComputedFields {
  location_line: string;
  contact_links: CvContactLink[];
}

export interface CvContactInformation {
  full_name: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  postal_code: string | null;
  linkedin_url: string | null;
  github_url: string | null;
  portfolio_url: string | null;
  other_urls: string[];
}

export interface CvProfessionalSummary {
  summary_text: string | null;
  key_highlights: string[];
}

export interface CvWorkExperience {
  title: string | null;
  company: string | null;
  location: string | null;
  start_date: string | null;
  end_date: string | null;
  duration: string | null;
  employment_type: string | null;
  responsibilities: string[];
  technologies: string[];
}

export interface CvEducation {
  institution: string | null;
  degree: string | null;
  field_of_study: string | null;
  location: string | null;
  start_date: string | null;
  end_date: string | null;
  gpa: string | null;
  honors: string[];
  relevant_coursework: string[];
}

export interface CvTechnicalSkills {
  programming_languages: string[];
  frameworks: string[];
  databases: string[];
  tools: string[];
  cloud_platforms: string[];
  operating_systems: string[];
  other_technical: string[];
}

export interface CvSoftSkills {
  leadership: string[];
  communication: string[];
  problem_solving: string[];
  teamwork: string[];
  other_soft_skills: string[];
}

export interface CvProject {
  name: string | null;
  technologies: string[];
  url: string | null;
  start_date: string | null;
  end_date: string | null;
  team_size: string | null;
  role: string | null;
  features: string[];
}

export interface CvCertification {
  name: string | null;
  issuer: string | null;
  issue_date: string | null;
  expiry_date: string | null;
  credential_id: string | null;
  verification_url: string | null;
}

export interface CvLanguage {
  language: string | null;
  proficiency: string | null;
  certification: string | null;
}

export interface CvAchievement {
  title: string | null;
  issuer: string | null;
  date: string | null;
  description: string | null;
}

export interface CvPublication {
  title: string | null;
  authors: string[];
  publication: string | null;
  date: string | null;
  url: string | null;
  doi: string | null;
}

export interface CvVolunteerExperience {
  organization: string | null;
  role: string | null;
  location: string | null;
  start_date: string | null;
  end_date: string | null;
  description: string[];
}

export interface CvReference {
  name: string | null;
  title: string | null;
  company: string | null;
  email: string | null;
  phone: string | null;
  relationship: string | null;
}

export interface CvAdditionalStructuredItem {
  name: string | null;
  summary: string | null;
}

export interface CvAdditionalSection {
  section_name: string | null;
  content: string | null;
  structured_items: CvAdditionalStructuredItem[];
}

export const CV_BUILDER_SECTION_IDS = [
  "contact",
  "summary",
  "experience",
  "education",
  "skills",
  "projects",
  "certifications",
  "languages",
  "achievements",
  "publications",
  "volunteer",
  "references",
  "additional",
] as const;

export type CvBuilderSectionId = (typeof CV_BUILDER_SECTION_IDS)[number];

export type CvBuilderTechnicalSkillCategory =
  keyof CvTechnicalSkills;
export type CvBuilderSoftSkillCategory =
  keyof CvSoftSkills;
export type CvBuilderSkillCategoryId =
  | CvBuilderTechnicalSkillCategory
  | CvBuilderSoftSkillCategory;

export interface CvBuilderSkillCategoryValue {
  category: CvBuilderSkillCategoryId;
  group: "technical" | "soft";
  values: string[];
}

export interface CvBuilderSkillsSnapshot {
  technical_skills: CvTechnicalSkills;
  soft_skills: CvSoftSkills;
}

export interface CvBuilderSectionAtomInput<
  TCurrent = unknown,
  TAnalysis = unknown,
> {
  targetId: string;
  label: string;
  current: TCurrent;
  analysis: TAnalysis | null;
  recommendations: string[];
  atsFlags: string[];
}

export type CvBuilderSuggestionProvenance =
  | "preserved"
  | "improved"
  | "inferred"
  | "placeholder";

export interface CvBuilderSuggestionResultAtom<TSuggestion = unknown> {
  targetId: string;
  label: string;
  suggestion: TSuggestion;
  provenance: CvBuilderSuggestionProvenance;
  notes: string[];
  inputChecksum: string;
}

export interface CvBuilderSuggestionRequestEnvelope<
  TCurrent = unknown,
  TAnalysis = unknown,
> {
  sessionId: string;
  sections: Array<CvBuilderSectionAtomInput<TCurrent, TAnalysis>>;
}

export interface CvBuilderSuggestionResponseEnvelope<TSuggestion = unknown> {
  sectionId: CvBuilderSectionId;
  appliedTargets: Array<CvBuilderSuggestionResultAtom<TSuggestion>>;
  runId: string;
  generatedAt: string;
}

export interface CvBuilderSectionCurrentValueMap {
  contact: CvContactInformation;
  summary: CvProfessionalSummary;
  experience: CvWorkExperience;
  education: CvEducation;
  skills: CvBuilderSkillCategoryValue;
  projects: CvProject;
  certifications: CvCertification;
  languages: CvLanguage;
  achievements: CvAchievement;
  publications: CvPublication;
  volunteer: CvVolunteerExperience;
  references: CvReference;
  additional: CvAdditionalSection;
}

export interface CvBuilderSectionSnapshotValueMap {
  contact: CvContactInformation;
  summary: CvProfessionalSummary;
  experience: CvWorkExperience[];
  education: CvEducation[];
  skills: CvBuilderSkillsSnapshot;
  projects: CvProject[];
  certifications: CvCertification[];
  languages: CvLanguage[];
  achievements: CvAchievement[];
  publications: CvPublication[];
  volunteer: CvVolunteerExperience[];
  references: CvReference[];
  additional: CvAdditionalSection[];
}

export type CvBuilderSectionSuggestionValueMap =
  CvBuilderSectionCurrentValueMap;

export type CvBuilderSectionAtomInputMap = {
  [K in CvBuilderSectionId]: CvBuilderSectionAtomInput<
    CvBuilderSectionCurrentValueMap[K],
    unknown
  >;
};

export type CvBuilderSuggestionRequestMap = {
  [K in CvBuilderSectionId]: CvBuilderSuggestionRequestEnvelope<
    CvBuilderSectionCurrentValueMap[K],
    unknown
  >;
};

export type CvBuilderSuggestionResponseMap = {
  [K in CvBuilderSectionId]: CvBuilderSuggestionResponseEnvelope<
    CvBuilderSectionSuggestionValueMap[K]
  >;
};

export interface CvBuilderDraftRecord {
  sessionId: string;
  doc: NormalizedCvDocument;
  updatedAt: string;
}

export interface CvBuilderSuggestionRunRecord<TSuggestion = unknown> {
  sessionId: string;
  sectionId: CvBuilderSectionId;
  runId: string;
  generatedAt: string;
  revertedAt: string | null;
  appliedTargets: Array<CvBuilderSuggestionResultAtom<TSuggestion>>;
  createdAt: string;
}

export type CvBuilderSuggestionRunRecordMap = {
  [K in CvBuilderSectionId]: CvBuilderSuggestionRunRecord<
    CvBuilderSectionSuggestionValueMap[K]
  >;
};

export interface CvBuilderSectionUndoRecord<TSnapshot = unknown> {
  sessionId: string;
  sectionId: CvBuilderSectionId;
  snapshot: TSnapshot;
  runId: string | null;
  updatedAt: string;
}

export type CvBuilderSectionUndoRecordMap = {
  [K in CvBuilderSectionId]: CvBuilderSectionUndoRecord<
    CvBuilderSectionSnapshotValueMap[K]
  >;
};

export interface NormalizedCvDocument {
  contact_information: CvContactInformation;
  professional_summary: CvProfessionalSummary;
  work_experience: CvWorkExperience[];
  education: CvEducation[];
  technical_skills: CvTechnicalSkills;
  soft_skills: CvSoftSkills;
  projects: CvProject[];
  certifications: CvCertification[];
  languages: CvLanguage[];
  achievements: CvAchievement[];
  publications: CvPublication[];
  volunteer_experience: CvVolunteerExperience[];
  references: CvReference[];
  additional_sections: CvAdditionalSection[];
  computed: CvComputedFields;
}

export interface CvAdditionalStructuredItemInput {
  name?: string | null;
  summary?: string | null;
}

export interface CvAdditionalSectionInput {
  section_name?: string | null;
  content?: string | null;
  structured_items?: CvAdditionalStructuredItemInput[] | null;
}

export interface CvDocumentInput {
  contact_information?: Partial<CvContactInformation> | null;
  professional_summary?: Partial<CvProfessionalSummary> | null;
  work_experience?: Array<Partial<CvWorkExperience>> | null;
  education?: Array<Partial<CvEducation>> | null;
  technical_skills?: Partial<CvTechnicalSkills> | null;
  soft_skills?: Partial<CvSoftSkills> | null;
  projects?: Array<Partial<CvProject>> | null;
  certifications?: Array<Partial<CvCertification>> | null;
  languages?: Array<Partial<CvLanguage>> | null;
  achievements?: Array<Partial<CvAchievement>> | null;
  publications?: Array<Partial<CvPublication>> | null;
  volunteer_experience?: Array<Partial<CvVolunteerExperience>> | null;
  references?: Array<Partial<CvReference>> | null;
  additional_sections?: CvAdditionalSectionInput[] | null;
}

export type CvTemplatePageSize = "A4" | "Letter";

export interface CvTemplateMargin {
  top: string;
  right: string;
  bottom: string;
  left: string;
}

export interface CvTemplateMeta {
  id: string;
  name: string;
  description: string;
  pageSize: CvTemplatePageSize;
  margins: CvTemplateMargin;
  fontKey: "computer-modern" | "inter";
}
