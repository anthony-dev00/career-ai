import { describe, expect, it } from "vitest";
import { buildRecommendedCvData } from "@/lib/cv/recommended-data";
import type { PartialCVAnalysisResponse } from "@/types/cv";

describe("buildRecommendedCvData", () => {
  it("fills the builder draft from analysis items for the extended section set", () => {
    const analysisData: PartialCVAnalysisResponse = {
      cv_data: {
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
      },
      analysis: {
        overall: null,
        metadata: {},
        contact: null,
        summary: null,
        experience: null,
        education: null,
        skills: null,
        projects: null,
        certifications: {
          ats_flags: [],
          recommendations: [],
          coverage: { missing_dates: [], missing_issuer: [] },
          signals: { currency_status: null, credibility_level: null },
          relevance_score: null,
          items: [
            {
              name: { original: "AWS Certified Developer", recommended: "AWS Certified Developer - Associate", issues: [], strengths: [] },
              issuer: { original: "AWS", recommended: "Amazon Web Services", issues: [], strengths: [] },
              issue_date: { original: "2024", recommended: null, issues: [], strengths: [] },
              expiry_date: null,
              credential_id: null,
              verification_url: null,
            },
          ],
        },
        languages: {
          ats_flags: [],
          recommendations: [],
          coverage: { missing_proficiency: [], missing_certification: [] },
          relevance_score: null,
          proficiency_clarity: null,
          redundancy_flags: [],
          items: [
            {
              language: { original: "Spanish", recommended: null, issues: [], strengths: [] },
              proficiency: { original: "Conversational", recommended: "Professional working proficiency", issues: [], strengths: [] },
              certification: null,
            },
          ],
        },
        achievements: {
          ats_flags: [],
          recommendations: [],
          metrics: { quantified_ratio: null },
          coverage: { missing_dates: [], missing_issuer: [] },
          leadership_signal: null,
          community_impact: null,
          credibility_signal: null,
          items: [
            {
              title: { original: "Top Performer", recommended: "Top Performer Award", issues: [], strengths: [] },
              issuer: { original: "Thorne", recommended: "Thorne Consulting", issues: [], strengths: [] },
              date: { original: "2025", recommended: null, issues: [], strengths: [] },
              description: { original: "Recognized for delivery", recommended: "Recognized for leading a high-priority delivery program.", issues: [], strengths: [] },
            },
          ],
        },
        publications: {
          ats_flags: [],
          recommendations: [],
          coverage: { missing_venue: [], missing_date: [], missing_url_or_doi: [] },
          credibility_signal: null,
          relevance_score: null,
          author_role_clarity: null,
          items: [
            {
              title: { original: "Designing Resume Systems", recommended: null, issues: [], strengths: [] },
              authors: [{ original: "Taylor Example", recommended: null, issues: [], strengths: [] }],
              publication: { original: "Engineering Weekly", recommended: null, issues: [], strengths: [] },
              date: { original: "2023", recommended: null, issues: [], strengths: [] },
              url: { original: "https://example.com/publication", recommended: null, issues: [], strengths: [] },
              doi: null,
            },
          ],
        },
        volunteer: {
          ats_flags: [],
          recommendations: [],
          chronology: { missing_dates: [], date_inconsistencies: [] },
          impact_signal: null,
          leadership_signal: null,
          relevance_score: null,
          items: [
            {
              organization: { original: "Code Club", recommended: null, issues: [], strengths: [] },
              role: { original: "Mentor", recommended: null, issues: [], strengths: [] },
              location: null,
              start_date: { original: "2024", recommended: null, issues: [], strengths: [] },
              end_date: { original: "Present", recommended: null, issues: [], strengths: [] },
              description: [{ original: "Coached students", recommended: "Coached students on introductory web development projects.", issues: [], strengths: [] }],
            },
          ],
        },
        references: {
          ats_flags: [],
          recommendations: [],
          completeness_score: null,
          consent_risk: null,
          formatting_issues: [],
          items: [
            {
              name: { original: "Jordan Manager", recommended: null, issues: [], strengths: [] },
              title: { original: "Director of Engineering", recommended: null, issues: [], strengths: [] },
              company: { original: "Thorne Consulting", recommended: null, issues: [], strengths: [] },
              email: { original: "jordan@example.com", recommended: null, issues: [], strengths: [] },
              phone: null,
              relationship: { original: "Manager", recommended: null, issues: [], strengths: [] },
            },
          ],
        },
        additional_sections: {
          items: [
            {
              section_name: { original: "Interests", recommended: "Professional Interests", issues: [], strengths: [] },
              content: { original: "Developer education", recommended: "Developer education and product strategy", issues: [], strengths: [] },
              structured_items: [
                {
                  name: { original: "Speaker", recommended: null, issues: [], strengths: [] },
                  summary: { original: "Meetup talks", recommended: "Presented practical engineering talks at local meetups.", issues: [], strengths: [] },
                },
              ],
            },
          ],
        },
      },
    };

    const recommended = buildRecommendedCvData(analysisData);

    expect(recommended.certifications?.[0]).toMatchObject({
      name: "AWS Certified Developer - Associate",
      issuer: "Amazon Web Services",
      issue_date: "2024",
    });
    expect(recommended.languages?.[0]).toMatchObject({
      language: "Spanish",
      proficiency: "Professional working proficiency",
    });
    expect(recommended.achievements?.[0]).toMatchObject({
      title: "Top Performer Award",
      issuer: "Thorne Consulting",
    });
    expect(recommended.publications?.[0]?.authors).toEqual(["Taylor Example"]);
    expect(recommended.volunteer_experience?.[0]?.description).toEqual([
      "Coached students on introductory web development projects.",
    ]);
    expect(recommended.references?.[0]?.email).toBe("jordan@example.com");
    expect(recommended.additional_sections?.[0]).toMatchObject({
      section_name: "Professional Interests",
      content: "Developer education and product strategy",
    });
  });
});
