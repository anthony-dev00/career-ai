import { normalizeCv } from "@thorneai/templates";
import { describe, expect, it } from "vitest";
import type { CVData, PartialCVAnalysisResponse } from "@/types/cv";
import {
  CV_BUILDER_SECTION_IDS,
  applyBuilderSuggestionResponse,
  buildBuilderSuggestionRequest,
  getSectionSnapshot,
  hasSuggestableTargets,
  replaceSectionSnapshot,
} from "@/lib/cv/builderSuggestions";

function recommendation(action: string, title = action) {
  return {
    title,
    action,
    rationale: "Improve clarity and recruiter readability.",
    evidence: [],
  };
}

function createCvData(): CVData {
  return {
    contact_information: {
      full_name: "Taylor Example",
      email: "taylor@example.com",
      phone: "555-0101",
      address: null,
      city: "Austin",
      state: "Texas",
      country: "USA",
      postal_code: null,
      linkedin_url: "https://linkedin.com/in/taylor",
      github_url: "https://github.com/taylor",
      portfolio_url: null,
      other_urls: [],
    },
    professional_summary: {
      summary_text: "Full stack engineer with startup and enterprise experience.",
      key_highlights: ["Built internal platforms", "Led customer-facing launches"],
    },
    work_experience: [
      {
        title: "Software Engineer",
        company: "Thorne Consulting",
        location: "Remote",
        start_date: "2022",
        end_date: "Present",
        duration: null,
        employment_type: "Full-time",
        responsibilities: ["Built a client portal", "Reduced manual ops work"],
        technologies: ["TypeScript", "React", "Postgres"],
      },
    ],
    education: [
      {
        institution: "State University",
        degree: "B.S.",
        field_of_study: "Computer Science",
        location: null,
        start_date: "2018",
        end_date: "2022",
        gpa: null,
        honors: ["Dean's List"],
        relevant_coursework: ["Algorithms"],
      },
    ],
    technical_skills: {
      programming_languages: ["TypeScript"],
      frameworks: ["React"],
      databases: ["Postgres"],
      tools: ["Git"],
      cloud_platforms: ["AWS"],
      operating_systems: ["macOS"],
      other_technical: ["REST APIs"],
    },
    soft_skills: {
      leadership: ["Mentoring"],
      communication: ["Stakeholder communication"],
      problem_solving: ["Root cause analysis"],
      teamwork: ["Cross-functional collaboration"],
      other_soft_skills: ["Prioritization"],
    },
    projects: [
      {
        name: "Client Portal",
        technologies: ["React", "Node.js"],
        url: "https://example.com",
        start_date: "2023",
        end_date: "2024",
        team_size: "4",
        role: "Lead developer",
        features: ["Released appointment scheduling"],
      },
    ],
    certifications: [
      {
        name: "AWS Developer Associate",
        issuer: "Amazon",
        issue_date: "2024",
        expiry_date: null,
        credential_id: "ABC123",
        verification_url: null,
      },
    ],
    languages: [
      {
        language: "English",
        proficiency: "Native",
        certification: null,
      },
    ],
    achievements: [
      {
        title: "Hackathon Winner",
        issuer: "Thorne Consulting",
        date: "2024",
        description: "Won first place for an AI workflow prototype.",
      },
    ],
    publications: [
      {
        title: "Modern CV Systems",
        authors: ["Taylor Example"],
        publication: "Engineering Weekly",
        date: "2023",
        url: "https://example.com/cv-systems",
        doi: null,
      },
    ],
    volunteer_experience: [
      {
        organization: "Code Club",
        role: "Mentor",
        location: "Austin",
        start_date: "2021",
        end_date: "Present",
        description: ["Coached students on web development"],
      },
    ],
    references: [
      {
        name: "Jordan Manager",
        title: "Director of Engineering",
        company: "Thorne Consulting",
        email: "jordan@example.com",
        phone: null,
        relationship: "Manager",
      },
    ],
    additional_sections: [
      {
        section_name: "Interests",
        content: "Product strategy and developer education",
        structured_items: [
          {
            name: "Speaker",
            summary: "Presented at local meetups",
          },
        ],
      },
    ],
  };
}

function createAnalysis(): PartialCVAnalysisResponse {
  return {
    analysis: {
      contact: {
        ats_flags: ["Missing portfolio URL"],
        recommendations: [recommendation("Add a portfolio link", "Add portfolio")],
        items: {
          full_name: null,
          email: null,
          phone: null,
          address: null,
          city: null,
          state: null,
          country: null,
          postal_code: null,
          linkedin_url: null,
          github_url: null,
          portfolio_url: null,
          other_urls: [],
        },
      },
      summary: {
        ats_flags: ["Summary could be more targeted"],
        recommendations: [recommendation("Mention the target role", "Target role")],
        items: {
          summary_text: null,
          key_highlights: [],
        },
      },
      experience: {
        ats_flags: ["Bullets lack metrics"],
        recommendations: [recommendation("Quantify impact where possible", "Add outcomes")],
        items: [
          {
            title: null,
            company: null,
            location: null,
            start_date: null,
            end_date: null,
            duration: null,
            employment_type: null,
            responsibilities: [],
            technologies: [],
          },
        ],
      },
      education: {
        ats_flags: [],
        recommendations: [
          recommendation(
            "Use standardized degree wording",
            "Standardize degree",
          ),
        ],
        items: [
          {
            institution: null,
            degree: null,
            field_of_study: null,
            location: null,
            start_date: null,
            end_date: null,
            gpa: null,
            honors: [],
            relevant_coursework: [],
          },
        ],
      },
      skills: {
        ats_flags: ["Skills list should be deduplicated"],
        recommendations: [
          recommendation("Keep canonical skill names", "Trim duplicates"),
        ],
        items: {
          technical_skills: {
            programming_languages: [],
            frameworks: [],
            databases: [],
            tools: [],
            cloud_platforms: [],
            operating_systems: [],
            other_technical: [],
          },
          soft_skills: {
            leadership: [],
            communication: [],
            problem_solving: [],
            teamwork: [],
            other_soft_skills: [],
          },
        },
      },
      projects: {
        ats_flags: [],
        recommendations: [recommendation("Highlight what shipped", "Add outcomes")],
        items: [
          {
            name: null,
            url: null,
            role: null,
            start_date: null,
            end_date: null,
            team_size: null,
            technologies: [],
            features: [],
            quantified_metrics: [],
          },
        ],
      },
      certifications: {
        ats_flags: [],
        recommendations: [
          recommendation(
            "Use the official issuer name",
            "Normalize certification",
          ),
        ],
        items: [
          {
            name: null,
            issuer: null,
            issue_date: null,
            expiry_date: null,
            credential_id: null,
            verification_url: null,
          },
        ],
      },
      languages: {
        ats_flags: [],
        recommendations: [
          recommendation(
            "Use a standard proficiency term",
            "Clarify proficiency",
          ),
        ],
        items: [
          {
            language: null,
            proficiency: null,
            certification: null,
          },
        ],
      },
      achievements: {
        ats_flags: [],
        recommendations: [recommendation("Make the outcome clearer", "Add impact")],
        items: [
          {
            title: null,
            issuer: null,
            date: null,
            description: null,
          },
        ],
      },
      publications: {
        ats_flags: [],
        recommendations: [
          recommendation("Normalize the venue and URL", "Clean citation"),
        ],
        items: [
          {
            title: null,
            authors: [],
            publication: null,
            date: null,
            url: null,
            doi: null,
          },
        ],
      },
      volunteer: {
        ats_flags: [],
        recommendations: [
          recommendation(
            "Clarify the result of the work",
            "Highlight service impact",
          ),
        ],
        items: [
          {
            organization: null,
            role: null,
            location: null,
            start_date: null,
            end_date: null,
            description: [],
          },
        ],
      },
      references: {
        ats_flags: [],
        recommendations: [
          recommendation(
            "Only include approved reference details",
            "Confirm consent",
          ),
        ],
        items: [
          {
            name: null,
            title: null,
            company: null,
            email: null,
            phone: null,
            relationship: null,
          },
        ],
      },
      additional_sections: {
        items: [
          {
            section_name: null,
            content: null,
            structured_items: [],
          },
        ],
      },
      metadata: {
        target_role: "Senior Software Engineer",
      },
    },
  } as unknown as PartialCVAnalysisResponse;
}

describe("builderSuggestions", () => {
  it("atomizes every builder section from the normalized document", () => {
    const doc = normalizeCv(createCvData() as unknown);
    const analysis = createAnalysis();

    for (const sectionId of CV_BUILDER_SECTION_IDS) {
      const request = buildBuilderSuggestionRequest(
        sectionId,
        "session-1",
        doc,
        analysis,
      );

      expect(request.sessionId).toBe("session-1");
      expect(request.sections.length).toBeGreaterThan(0);
      expect(hasSuggestableTargets(doc, analysis, sectionId)).toBe(true);
    }

    expect(
      buildBuilderSuggestionRequest("skills", "session-1", doc, analysis).sections,
    ).toHaveLength(12);
    expect(
      buildBuilderSuggestionRequest("summary", "session-1", doc, analysis).sections[0]
        ?.targetId,
    ).toBe("summary:root");
  });

  it("applies a suggestion response and restores the previous snapshot on revert", () => {
    const doc = normalizeCv(createCvData() as unknown);
    const snapshot = getSectionSnapshot(doc, "summary");

    const updated = applyBuilderSuggestionResponse(doc, {
      sectionId: "summary",
      runId: "run-1",
      generatedAt: "2026-03-06T12:00:00.000Z",
      appliedTargets: [
        {
          targetId: "summary:root",
          label: "Summary",
          suggestion: {
            summary_text:
              "Senior software engineer who ships customer-facing products and internal platforms.",
            key_highlights: [
              "Scaled internal workflow tooling",
              "Led product launches across teams",
            ],
          },
          provenance: "improved",
          notes: [],
          inputChecksum: "ck_test",
        },
      ],
    });

    expect(updated.professional_summary.summary_text).toContain(
      "Senior software engineer",
    );

    const restored = replaceSectionSnapshot(updated, "summary", snapshot);
    expect(restored.professional_summary.summary_text).toBe(
      doc.professional_summary.summary_text,
    );
    expect(restored.professional_summary.key_highlights).toEqual(
      doc.professional_summary.key_highlights,
    );
  });
});
