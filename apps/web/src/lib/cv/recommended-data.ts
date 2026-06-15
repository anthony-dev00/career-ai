import type { CVData, FieldValue, PartialCVAnalysisResponse } from "@/types/cv";

type NullableString = string | null;

type PartialFieldValue = Pick<FieldValue, "original" | "recommended">;

function cleanString(value: unknown): NullableString {
  if (value === null || value === undefined) return null;
  const text = String(value).trim();
  return text.length > 0 ? text : null;
}

function cleanStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => cleanString(item))
    .filter((item): item is string => Boolean(item));
}

function pickRecommended(field: unknown): NullableString {
  if (!field || typeof field !== "object" || Array.isArray(field)) {
    return null;
  }
  const parsed = field as PartialFieldValue;
  return cleanString(parsed.recommended) ?? cleanString(parsed.original);
}

function resolveString(base: unknown, field: unknown): NullableString {
  return pickRecommended(field) ?? cleanString(base);
}

function resolveStringList(base: unknown, fields: unknown): string[] {
  if (Array.isArray(fields)) {
    const fromFields = fields
      .map((entry) => pickRecommended(entry))
      .filter((item): item is string => Boolean(item));
    if (fromFields.length > 0) {
      return fromFields;
    }
  }
  return cleanStringList(base);
}

function emptyCvData(): CVData {
  return {
    contact_information: null,
    professional_summary: null,
    work_experience: null,
    education: null,
    technical_skills: null,
    soft_skills: null,
    projects: null,
    certifications: null,
    languages: null,
    achievements: null,
    publications: null,
    volunteer_experience: null,
    references: null,
    additional_sections: null,
  };
}

export function buildRecommendedCvData(
  analysisData: PartialCVAnalysisResponse | null | undefined,
): CVData {
  if (!analysisData) {
    return emptyCvData();
  }

  const base: CVData = analysisData.cv_data ?? emptyCvData();
  const analysis = analysisData.analysis;

  const contactItems = analysis?.contact?.items;
  const summaryItems = analysis?.summary?.items;
  const experienceItems = analysis?.experience?.items;
  const educationItems = analysis?.education?.items;
  const skillsItems = analysis?.skills?.items;
  const projectsItems = analysis?.projects?.items;
  const certificationsItems = analysis?.certifications?.items;
  const languagesItems = analysis?.languages?.items;
  const achievementsItems = analysis?.achievements?.items;
  const publicationsItems = analysis?.publications?.items;
  const volunteerItems = analysis?.volunteer?.items;
  const referencesItems = analysis?.references?.items;
  const additionalItems = analysis?.additional_sections?.items;

  const baseContact = base.contact_information ?? null;
  const recommendedContact = {
    full_name: resolveString(baseContact?.full_name, contactItems?.full_name),
    email: resolveString(baseContact?.email, contactItems?.email),
    phone: resolveString(baseContact?.phone, contactItems?.phone),
    address: resolveString(baseContact?.address, contactItems?.address),
    city: resolveString(baseContact?.city, contactItems?.city),
    state: resolveString(baseContact?.state, contactItems?.state),
    country: resolveString(baseContact?.country, contactItems?.country),
    postal_code: resolveString(baseContact?.postal_code, contactItems?.postal_code),
    linkedin_url: resolveString(baseContact?.linkedin_url, contactItems?.linkedin_url),
    github_url: resolveString(baseContact?.github_url, contactItems?.github_url),
    portfolio_url: resolveString(baseContact?.portfolio_url, contactItems?.portfolio_url),
    other_urls: resolveStringList(baseContact?.other_urls, contactItems?.other_urls),
  };

  const baseSummary = base.professional_summary ?? null;
  const recommendedSummary = {
    summary_text: resolveString(baseSummary?.summary_text, summaryItems?.summary_text),
    key_highlights: resolveStringList(
      baseSummary?.key_highlights,
      summaryItems?.key_highlights,
    ),
  };

  const baseExperience = Array.isArray(base.work_experience)
    ? base.work_experience
    : [];
  const recommendedExperience: NonNullable<CVData["work_experience"]> =
    Array.isArray(experienceItems)
    ? Array.from({
        length: Math.max(baseExperience.length, experienceItems.length),
      })
        .map((_, index) => {
          const source = baseExperience[index];
          const item = experienceItems[index];
          if (!source && !item) return null;
          return {
            title: resolveString(source?.title, item?.title),
            company: resolveString(source?.company, item?.company),
            location: resolveString(source?.location, item?.location),
            start_date: resolveString(source?.start_date, item?.start_date),
            end_date: resolveString(source?.end_date, item?.end_date),
            duration: resolveString(source?.duration, item?.duration),
            employment_type: resolveString(
              source?.employment_type,
              item?.employment_type,
            ),
            responsibilities: resolveStringList(
              source?.responsibilities,
              item?.responsibilities,
            ),
            technologies: resolveStringList(source?.technologies, item?.technologies),
          };
        })
        .filter(
          (
            entry,
          ): entry is NonNullable<CVData["work_experience"]>[number] =>
            Boolean(entry),
        )
    : baseExperience;

  const baseEducation = Array.isArray(base.education) ? base.education : [];
  const recommendedEducation: NonNullable<CVData["education"]> = Array.isArray(
    educationItems,
  )
    ? Array.from({
        length: Math.max(baseEducation.length, educationItems.length),
      })
        .map((_, index) => {
          const source = baseEducation[index];
          const item = educationItems[index];
          if (!source && !item) return null;
          return {
            institution: resolveString(source?.institution, item?.institution),
            degree: resolveString(source?.degree, item?.degree),
            field_of_study: resolveString(source?.field_of_study, item?.field_of_study),
            location: resolveString(source?.location, item?.location),
            start_date: resolveString(source?.start_date, item?.start_date),
            end_date: resolveString(source?.end_date, item?.end_date),
            gpa: resolveString(source?.gpa, item?.gpa),
            honors: resolveStringList(source?.honors, item?.honors),
            relevant_coursework: resolveStringList(
              source?.relevant_coursework,
              item?.relevant_coursework,
            ),
          };
        })
        .filter(
          (entry): entry is NonNullable<CVData["education"]>[number] =>
            Boolean(entry),
        )
    : baseEducation;

  const baseTechnicalSkills = base.technical_skills ?? null;
  const baseSoftSkills = base.soft_skills ?? null;
  const technicalSkillItems = skillsItems?.technical_skills;
  const softSkillItems = skillsItems?.soft_skills;

  const recommendedTechnicalSkills = {
    programming_languages: resolveStringList(
      baseTechnicalSkills?.programming_languages,
      technicalSkillItems?.programming_languages,
    ),
    frameworks: resolveStringList(
      baseTechnicalSkills?.frameworks,
      technicalSkillItems?.frameworks,
    ),
    databases: resolveStringList(
      baseTechnicalSkills?.databases,
      technicalSkillItems?.databases,
    ),
    tools: resolveStringList(baseTechnicalSkills?.tools, technicalSkillItems?.tools),
    cloud_platforms: resolveStringList(
      baseTechnicalSkills?.cloud_platforms,
      technicalSkillItems?.cloud_platforms,
    ),
    operating_systems: resolveStringList(
      baseTechnicalSkills?.operating_systems,
      technicalSkillItems?.operating_systems,
    ),
    other_technical: resolveStringList(
      baseTechnicalSkills?.other_technical,
      technicalSkillItems?.other_technical,
    ),
  };

  const recommendedSoftSkills = {
    leadership: resolveStringList(baseSoftSkills?.leadership, softSkillItems?.leadership),
    communication: resolveStringList(
      baseSoftSkills?.communication,
      softSkillItems?.communication,
    ),
    problem_solving: resolveStringList(
      baseSoftSkills?.problem_solving,
      softSkillItems?.problem_solving,
    ),
    teamwork: resolveStringList(baseSoftSkills?.teamwork, softSkillItems?.teamwork),
    other_soft_skills: resolveStringList(
      baseSoftSkills?.other_soft_skills,
      softSkillItems?.other_soft_skills,
    ),
  };

  const baseProjects = Array.isArray(base.projects) ? base.projects : [];
  const recommendedProjects: NonNullable<CVData["projects"]> = Array.isArray(
    projectsItems,
  )
    ? Array.from({
        length: Math.max(baseProjects.length, projectsItems.length),
      })
        .map((_, index) => {
          const source = baseProjects[index];
          const item = projectsItems[index];
          if (!source && !item) return null;
          return {
            name: resolveString(source?.name, item?.name),
            technologies: resolveStringList(source?.technologies, item?.technologies),
            url: resolveString(source?.url, item?.url),
            start_date: resolveString(source?.start_date, item?.start_date),
            end_date: resolveString(source?.end_date, item?.end_date),
            team_size: resolveString(source?.team_size, item?.team_size),
            role: resolveString(source?.role, item?.role),
            features: resolveStringList(source?.features, item?.features),
          };
        })
        .filter(
          (entry): entry is NonNullable<CVData["projects"]>[number] =>
            Boolean(entry),
        )
    : baseProjects;

  const baseCertifications = Array.isArray(base.certifications)
    ? base.certifications
    : [];
  const recommendedCertifications: NonNullable<CVData["certifications"]> =
    Array.isArray(certificationsItems)
      ? Array.from({
          length: Math.max(baseCertifications.length, certificationsItems.length),
        })
          .map((_, index) => {
            const source = baseCertifications[index];
            const item = certificationsItems[index];
            if (!source && !item) return null;
            return {
              name: resolveString(source?.name, item?.name),
              issuer: resolveString(source?.issuer, item?.issuer),
              issue_date: resolveString(source?.issue_date, item?.issue_date),
              expiry_date: resolveString(source?.expiry_date, item?.expiry_date),
              credential_id: resolveString(
                source?.credential_id,
                item?.credential_id,
              ),
              verification_url: resolveString(
                source?.verification_url,
                item?.verification_url,
              ),
            };
          })
          .filter(
            (entry): entry is NonNullable<CVData["certifications"]>[number] =>
              Boolean(entry),
          )
      : baseCertifications;

  const baseLanguages = Array.isArray(base.languages) ? base.languages : [];
  const recommendedLanguages: NonNullable<CVData["languages"]> = Array.isArray(
    languagesItems,
  )
    ? Array.from({
        length: Math.max(baseLanguages.length, languagesItems.length),
      })
        .map((_, index) => {
          const source = baseLanguages[index];
          const item = languagesItems[index];
          if (!source && !item) return null;
          return {
            language: resolveString(source?.language, item?.language),
            proficiency: resolveString(source?.proficiency, item?.proficiency),
            certification: resolveString(
              source?.certification,
              item?.certification,
            ),
          };
        })
        .filter(
          (entry): entry is NonNullable<CVData["languages"]>[number] =>
            Boolean(entry),
        )
    : baseLanguages;

  const baseAchievements = Array.isArray(base.achievements)
    ? base.achievements
    : [];
  const recommendedAchievements: NonNullable<CVData["achievements"]> =
    Array.isArray(achievementsItems)
      ? Array.from({
          length: Math.max(baseAchievements.length, achievementsItems.length),
        })
          .map((_, index) => {
            const source = baseAchievements[index];
            const item = achievementsItems[index];
            if (!source && !item) return null;
            return {
              title: resolveString(source?.title, item?.title),
              issuer: resolveString(source?.issuer, item?.issuer),
              date: resolveString(source?.date, item?.date),
              description: resolveString(source?.description, item?.description),
            };
          })
          .filter(
            (entry): entry is NonNullable<CVData["achievements"]>[number] =>
              Boolean(entry),
          )
      : baseAchievements;

  const basePublications = Array.isArray(base.publications)
    ? base.publications
    : [];
  const recommendedPublications: NonNullable<CVData["publications"]> =
    Array.isArray(publicationsItems)
      ? Array.from({
          length: Math.max(basePublications.length, publicationsItems.length),
        })
          .map((_, index) => {
            const source = basePublications[index];
            const item = publicationsItems[index];
            if (!source && !item) return null;
            return {
              title: resolveString(source?.title, item?.title),
              authors: resolveStringList(source?.authors, item?.authors),
              publication: resolveString(source?.publication, item?.publication),
              date: resolveString(source?.date, item?.date),
              url: resolveString(source?.url, item?.url),
              doi: resolveString(source?.doi, item?.doi),
            };
          })
          .filter(
            (entry): entry is NonNullable<CVData["publications"]>[number] =>
              Boolean(entry),
          )
      : basePublications;

  const baseVolunteer = Array.isArray(base.volunteer_experience)
    ? base.volunteer_experience
    : [];
  const recommendedVolunteer: NonNullable<CVData["volunteer_experience"]> =
    Array.isArray(volunteerItems)
      ? Array.from({
          length: Math.max(baseVolunteer.length, volunteerItems.length),
        })
          .map((_, index) => {
            const source = baseVolunteer[index];
            const item = volunteerItems[index];
            if (!source && !item) return null;
            return {
              organization: resolveString(source?.organization, item?.organization),
              role: resolveString(source?.role, item?.role),
              location: resolveString(source?.location, item?.location),
              start_date: resolveString(source?.start_date, item?.start_date),
              end_date: resolveString(source?.end_date, item?.end_date),
              description: resolveStringList(source?.description, item?.description),
            };
          })
          .filter(
            (
              entry,
            ): entry is NonNullable<CVData["volunteer_experience"]>[number] =>
              Boolean(entry),
          )
      : baseVolunteer;

  const baseReferences = Array.isArray(base.references) ? base.references : [];
  const recommendedReferences: NonNullable<CVData["references"]> = Array.isArray(
    referencesItems,
  )
    ? Array.from({
        length: Math.max(baseReferences.length, referencesItems.length),
      })
        .map((_, index) => {
          const source = baseReferences[index];
          const item = referencesItems[index];
          if (!source && !item) return null;
          return {
            name: resolveString(source?.name, item?.name),
            title: resolveString(source?.title, item?.title),
            company: resolveString(source?.company, item?.company),
            email: resolveString(source?.email, item?.email),
            phone: resolveString(source?.phone, item?.phone),
            relationship: resolveString(source?.relationship, item?.relationship),
          };
        })
        .filter(
          (entry): entry is NonNullable<CVData["references"]>[number] =>
            Boolean(entry),
        )
    : baseReferences;

  const baseAdditional = Array.isArray(base.additional_sections)
    ? base.additional_sections
    : [];
  const recommendedAdditional: NonNullable<CVData["additional_sections"]> =
    Array.isArray(additionalItems)
      ? Array.from({
          length: Math.max(baseAdditional.length, additionalItems.length),
        })
          .map((_, index) => {
            const source = baseAdditional[index];
            const item = additionalItems[index];
            if (!source && !item) return null;
            return {
              section_name: resolveString(source?.section_name, item?.section_name),
              content: resolveString(source?.content, item?.content),
              structured_items: Array.isArray(item?.structured_items)
                ? item.structured_items
                    .map((structuredItem, structuredIndex) => ({
                      name: resolveString(
                        source?.structured_items?.[structuredIndex]?.name,
                        structuredItem?.name,
                      ),
                      summary: resolveString(
                        source?.structured_items?.[structuredIndex]?.summary,
                        structuredItem?.summary,
                      ),
                    }))
                    .filter(
                      (structuredItem) =>
                        structuredItem.name !== null ||
                        structuredItem.summary !== null,
                    )
                : source?.structured_items ?? [],
            };
          })
          .filter(
            (entry): entry is NonNullable<CVData["additional_sections"]>[number] =>
              Boolean(entry),
          )
      : baseAdditional;

  return {
    contact_information: recommendedContact,
    professional_summary: recommendedSummary,
    work_experience: recommendedExperience.length ? recommendedExperience : null,
    education: recommendedEducation.length ? recommendedEducation : null,
    technical_skills: recommendedTechnicalSkills,
    soft_skills: recommendedSoftSkills,
    projects: recommendedProjects.length ? recommendedProjects : null,
    certifications: recommendedCertifications.length
      ? recommendedCertifications
      : null,
    languages: recommendedLanguages.length ? recommendedLanguages : null,
    achievements: recommendedAchievements.length ? recommendedAchievements : null,
    publications: recommendedPublications.length ? recommendedPublications : null,
    volunteer_experience: recommendedVolunteer.length ? recommendedVolunteer : null,
    references: recommendedReferences.length ? recommendedReferences : null,
    additional_sections: recommendedAdditional.length ? recommendedAdditional : null,
  };
}
