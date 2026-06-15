import { z } from "zod";
import type { CvDocumentInput } from "@thorneai/types/cv";

const nullableString = z.string().nullish();
const stringArray = z.array(z.string()).optional();

const contactSchema = z
  .object({
    full_name: nullableString,
    email: nullableString,
    phone: nullableString,
    address: nullableString,
    city: nullableString,
    state: nullableString,
    country: nullableString,
    postal_code: nullableString,
    linkedin_url: nullableString,
    github_url: nullableString,
    portfolio_url: nullableString,
    other_urls: stringArray,
  })
  .partial()
  .nullish();

const summarySchema = z
  .object({
    summary_text: nullableString,
    key_highlights: stringArray,
  })
  .partial()
  .nullish();

const experienceSchema = z
  .object({
    title: nullableString,
    company: nullableString,
    location: nullableString,
    start_date: nullableString,
    end_date: nullableString,
    duration: nullableString,
    employment_type: nullableString,
    responsibilities: stringArray,
    technologies: stringArray,
  })
  .partial();

const educationSchema = z
  .object({
    institution: nullableString,
    degree: nullableString,
    field_of_study: nullableString,
    location: nullableString,
    start_date: nullableString,
    end_date: nullableString,
    gpa: nullableString,
    honors: stringArray,
    relevant_coursework: stringArray,
  })
  .partial();

const technicalSkillsSchema = z
  .object({
    programming_languages: stringArray,
    frameworks: stringArray,
    databases: stringArray,
    tools: stringArray,
    cloud_platforms: stringArray,
    operating_systems: stringArray,
    other_technical: stringArray,
  })
  .partial()
  .nullish();

const softSkillsSchema = z
  .object({
    leadership: stringArray,
    communication: stringArray,
    problem_solving: stringArray,
    teamwork: stringArray,
    other_soft_skills: stringArray,
  })
  .partial()
  .nullish();

const projectSchema = z
  .object({
    name: nullableString,
    technologies: stringArray,
    url: nullableString,
    start_date: nullableString,
    end_date: nullableString,
    team_size: nullableString,
    role: nullableString,
    features: stringArray,
  })
  .partial();

const certificationSchema = z
  .object({
    name: nullableString,
    issuer: nullableString,
    issue_date: nullableString,
    expiry_date: nullableString,
    credential_id: nullableString,
    verification_url: nullableString,
  })
  .partial();

const languageSchema = z
  .object({
    language: nullableString,
    proficiency: nullableString,
    certification: nullableString,
  })
  .partial();

const achievementSchema = z
  .object({
    title: nullableString,
    issuer: nullableString,
    date: nullableString,
    description: nullableString,
  })
  .partial();

const publicationSchema = z
  .object({
    title: nullableString,
    authors: stringArray,
    publication: nullableString,
    date: nullableString,
    url: nullableString,
    doi: nullableString,
  })
  .partial();

const volunteerSchema = z
  .object({
    organization: nullableString,
    role: nullableString,
    location: nullableString,
    start_date: nullableString,
    end_date: nullableString,
    description: stringArray,
  })
  .partial();

const referenceSchema = z
  .object({
    name: nullableString,
    title: nullableString,
    company: nullableString,
    email: nullableString,
    phone: nullableString,
    relationship: nullableString,
  })
  .partial();

const additionalStructuredItemSchema = z
  .object({
    name: nullableString,
    summary: nullableString,
  })
  .partial();

const additionalSectionSchema = z
  .object({
    section_name: nullableString,
    content: nullableString,
    structured_items: z.array(additionalStructuredItemSchema).nullish(),
  })
  .partial();

export const cvTemplateSchema: z.ZodType<CvDocumentInput> = z
  .object({
    contact_information: contactSchema,
    professional_summary: summarySchema,
    work_experience: z.array(experienceSchema).nullish(),
    education: z.array(educationSchema).nullish(),
    technical_skills: technicalSkillsSchema,
    soft_skills: softSkillsSchema,
    projects: z.array(projectSchema).nullish(),
    certifications: z.array(certificationSchema).nullish(),
    languages: z.array(languageSchema).nullish(),
    achievements: z.array(achievementSchema).nullish(),
    publications: z.array(publicationSchema).nullish(),
    volunteer_experience: z.array(volunteerSchema).nullish(),
    references: z.array(referenceSchema).nullish(),
    additional_sections: z.array(additionalSectionSchema).nullish(),
  })
  .partial();
