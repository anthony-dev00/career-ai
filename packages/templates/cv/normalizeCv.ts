import type {
  CvAdditionalSection,
  CvAchievement,
  CvCertification,
  CvComputedFields,
  CvContactInformation,
  CvDocumentInput,
  CvEducation,
  CvLanguage,
  CvProject,
  CvProfessionalSummary,
  CvPublication,
  CvReference,
  CvSoftSkills,
  CvTechnicalSkills,
  CvVolunteerExperience,
  CvWorkExperience,
  NormalizedCvDocument,
} from "@thorneai/types/cv";
import { cvTemplateSchema } from "./schema";

function asString(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text.length ? text : null;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const output: string[] = [];
  for (const item of value) {
    const text = asString(item);
    if (!text) continue;
    if (seen.has(text)) continue;
    seen.add(text);
    output.push(text);
  }
  return output;
}

function asRecord(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return {};
  }
  return value as Record<string, unknown>;
}

function normalizeContact(value: unknown): CvContactInformation {
  const source = asRecord(value);
  return {
    full_name: asString(source.full_name),
    email: asString(source.email),
    phone: asString(source.phone),
    address: asString(source.address),
    city: asString(source.city),
    state: asString(source.state),
    country: asString(source.country),
    postal_code: asString(source.postal_code),
    linkedin_url: asString(source.linkedin_url),
    github_url: asString(source.github_url),
    portfolio_url: asString(source.portfolio_url),
    other_urls: asStringArray(source.other_urls),
  };
}

function normalizeSummary(value: unknown): CvProfessionalSummary {
  const source = asRecord(value);
  return {
    summary_text: asString(source.summary_text),
    key_highlights: asStringArray(source.key_highlights),
  };
}

function normalizeExperienceEntry(value: unknown): CvWorkExperience {
  const source = asRecord(value);
  return {
    title: asString(source.title),
    company: asString(source.company),
    location: asString(source.location),
    start_date: asString(source.start_date),
    end_date: asString(source.end_date),
    duration: asString(source.duration),
    employment_type: asString(source.employment_type),
    responsibilities: asStringArray(source.responsibilities),
    technologies: asStringArray(source.technologies),
  };
}

function normalizeEducationEntry(value: unknown): CvEducation {
  const source = asRecord(value);
  return {
    institution: asString(source.institution),
    degree: asString(source.degree),
    field_of_study: asString(source.field_of_study),
    location: asString(source.location),
    start_date: asString(source.start_date),
    end_date: asString(source.end_date),
    gpa: asString(source.gpa),
    honors: asStringArray(source.honors),
    relevant_coursework: asStringArray(source.relevant_coursework),
  };
}

function normalizeTechnicalSkills(value: unknown): CvTechnicalSkills {
  const source = asRecord(value);
  return {
    programming_languages: asStringArray(source.programming_languages),
    frameworks: asStringArray(source.frameworks),
    databases: asStringArray(source.databases),
    tools: asStringArray(source.tools),
    cloud_platforms: asStringArray(source.cloud_platforms),
    operating_systems: asStringArray(source.operating_systems),
    other_technical: asStringArray(source.other_technical),
  };
}

function normalizeSoftSkills(value: unknown): CvSoftSkills {
  const source = asRecord(value);
  return {
    leadership: asStringArray(source.leadership),
    communication: asStringArray(source.communication),
    problem_solving: asStringArray(source.problem_solving),
    teamwork: asStringArray(source.teamwork),
    other_soft_skills: asStringArray(source.other_soft_skills),
  };
}

function normalizeProjectEntry(value: unknown): CvProject {
  const source = asRecord(value);
  return {
    name: asString(source.name),
    technologies: asStringArray(source.technologies),
    url: asString(source.url),
    start_date: asString(source.start_date),
    end_date: asString(source.end_date),
    team_size: asString(source.team_size),
    role: asString(source.role),
    features: asStringArray(source.features),
  };
}

function normalizeCertificationEntry(value: unknown): CvCertification {
  const source = asRecord(value);
  return {
    name: asString(source.name),
    issuer: asString(source.issuer),
    issue_date: asString(source.issue_date),
    expiry_date: asString(source.expiry_date),
    credential_id: asString(source.credential_id),
    verification_url: asString(source.verification_url),
  };
}

function normalizeLanguageEntry(value: unknown): CvLanguage {
  const source = asRecord(value);
  return {
    language: asString(source.language),
    proficiency: asString(source.proficiency),
    certification: asString(source.certification),
  };
}

function normalizeAchievementEntry(value: unknown): CvAchievement {
  const source = asRecord(value);
  return {
    title: asString(source.title),
    issuer: asString(source.issuer),
    date: asString(source.date),
    description: asString(source.description),
  };
}

function normalizePublicationEntry(value: unknown): CvPublication {
  const source = asRecord(value);
  return {
    title: asString(source.title),
    authors: asStringArray(source.authors),
    publication: asString(source.publication),
    date: asString(source.date),
    url: asString(source.url),
    doi: asString(source.doi),
  };
}

function normalizeVolunteerEntry(value: unknown): CvVolunteerExperience {
  const source = asRecord(value);
  return {
    organization: asString(source.organization),
    role: asString(source.role),
    location: asString(source.location),
    start_date: asString(source.start_date),
    end_date: asString(source.end_date),
    description: asStringArray(source.description),
  };
}

function normalizeReferenceEntry(value: unknown): CvReference {
  const source = asRecord(value);
  return {
    name: asString(source.name),
    title: asString(source.title),
    company: asString(source.company),
    email: asString(source.email),
    phone: asString(source.phone),
    relationship: asString(source.relationship),
  };
}

function normalizeAdditionalSection(value: unknown): CvAdditionalSection {
  const source = asRecord(value);
  return {
    section_name: asString(source.section_name),
    content: asString(source.content),
    structured_items: Array.isArray(source.structured_items)
      ? source.structured_items.map((item) => {
          const mapped = asRecord(item);
          return {
            name: asString(mapped.name),
            summary: asString(mapped.summary),
          };
        })
      : [],
  };
}

function computeFields(contact: CvContactInformation): CvComputedFields {
  const locationParts = [contact.city, contact.state, contact.country].filter(
    (item): item is string => Boolean(item),
  );

  if (contact.postal_code) {
    locationParts.push(contact.postal_code);
  }

  const contact_links = [
    contact.linkedin_url
      ? { label: "LinkedIn", url: contact.linkedin_url, text: contact.linkedin_url }
      : null,
    contact.github_url
      ? { label: "GitHub", url: contact.github_url, text: contact.github_url }
      : null,
    contact.portfolio_url
      ? { label: "Portfolio", url: contact.portfolio_url, text: contact.portfolio_url }
      : null,
    ...contact.other_urls.map((url) => ({ label: "Link", url, text: url })),
  ].filter((item): item is { label: string; url: string; text: string } => Boolean(item));

  return {
    location_line: locationParts.join(", "),
    contact_links,
  };
}

export function normalizeCv(raw: unknown): NormalizedCvDocument {
  const parsed = cvTemplateSchema.parse(raw) as CvDocumentInput;

  const contact = normalizeContact(parsed.contact_information);
  const summary = normalizeSummary(parsed.professional_summary);

  return {
    contact_information: contact,
    professional_summary: summary,
    work_experience: Array.isArray(parsed.work_experience)
      ? parsed.work_experience.map((item) => normalizeExperienceEntry(item))
      : [],
    education: Array.isArray(parsed.education)
      ? parsed.education.map((item) => normalizeEducationEntry(item))
      : [],
    technical_skills: normalizeTechnicalSkills(parsed.technical_skills),
    soft_skills: normalizeSoftSkills(parsed.soft_skills),
    projects: Array.isArray(parsed.projects)
      ? parsed.projects.map((item) => normalizeProjectEntry(item))
      : [],
    certifications: Array.isArray(parsed.certifications)
      ? parsed.certifications.map((item) => normalizeCertificationEntry(item))
      : [],
    languages: Array.isArray(parsed.languages)
      ? parsed.languages.map((item) => normalizeLanguageEntry(item))
      : [],
    achievements: Array.isArray(parsed.achievements)
      ? parsed.achievements.map((item) => normalizeAchievementEntry(item))
      : [],
    publications: Array.isArray(parsed.publications)
      ? parsed.publications.map((item) => normalizePublicationEntry(item))
      : [],
    volunteer_experience: Array.isArray(parsed.volunteer_experience)
      ? parsed.volunteer_experience.map((item) => normalizeVolunteerEntry(item))
      : [],
    references: Array.isArray(parsed.references)
      ? parsed.references.map((item) => normalizeReferenceEntry(item))
      : [],
    additional_sections: Array.isArray(parsed.additional_sections)
      ? parsed.additional_sections.map((item) => normalizeAdditionalSection(item))
      : [],
    computed: computeFields(contact),
  };
}
