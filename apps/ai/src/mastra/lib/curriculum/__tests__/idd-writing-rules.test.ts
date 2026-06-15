import { describe, it, expect } from "vitest";
import {
  BASELINE_INCLUSIVE_LANGUAGE,
  CURRICULUM_IDD_WRITING_RULES,
} from "../idd-writing-rules";

describe("CURRICULUM_IDD_WRITING_RULES", () => {
  it("enforces a maximum of 15 words per sentence", () => {
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("15 words");
  });

  it("enforces a maximum of 3 sentences per paragraph", () => {
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("3 sentences");
  });

  it("targets a grade 5-6 reading level", () => {
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("Grade 5-6");
  });

  it("specifies support-first ordering: Why → What → How", () => {
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("Why");
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("What");
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("How");
    // Verify ordering: Why appears before What, What appears before How
    const whyIndex = CURRICULUM_IDD_WRITING_RULES.indexOf("**Why**");
    const whatIndex = CURRICULUM_IDD_WRITING_RULES.indexOf("**What**");
    const howIndex = CURRICULUM_IDD_WRITING_RULES.indexOf("**How**");
    expect(whyIndex).toBeLessThan(whatIndex);
    expect(whatIndex).toBeLessThan(howIndex);
  });

  it("prohibits idioms and figurative language", () => {
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("No idioms");
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("No metaphors");
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("No figurative language");
  });

  it("limits tables to 2 columns maximum", () => {
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("2 columns");
  });

  it("limits lists to 5 items maximum", () => {
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("5 items");
  });

  it("prohibits nested lists", () => {
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("No nested lists");
  });

  it("limits blockquotes to 2 sentences", () => {
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("2 sentences");
  });

  it("requires Explain → Example → Ask teaching pattern", () => {
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("Explain");
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("Example");
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("Ask");
  });

  it("requires bold first use of key terms with inline definition", () => {
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("Bold the first use");
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("plain-language definition");
  });

  it("requires key terms to be repeated exactly with no synonyms", () => {
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("Repeat key terms exactly");
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("Do not use synonyms");
  });

  it("mandates you language and present tense", () => {
    expect(CURRICULUM_IDD_WRITING_RULES).toContain('"you" language');
    expect(CURRICULUM_IDD_WRITING_RULES).toContain("present tense");
  });

  it("is free of disability-framework labels", () => {
    expect(CURRICULUM_IDD_WRITING_RULES).toContain(
      "Disability-Framework Labels",
    );
    expect(CURRICULUM_IDD_WRITING_RULES).toContain(
      "Do not use labels that frame disability as a deficit",
    );
  });
});

describe("BASELINE_INCLUSIVE_LANGUAGE", () => {
  it("uses person-first language with person with a disability example", () => {
    expect(BASELINE_INCLUSIVE_LANGUAGE).toContain("person with a disability");
  });

  it("lists retarded as a prohibited term", () => {
    expect(BASELINE_INCLUSIVE_LANGUAGE).toContain("retarded");
  });

  it("lists afflicted as a prohibited term", () => {
    expect(BASELINE_INCLUSIVE_LANGUAGE).toContain("afflicted");
  });

  it("lists victim as a prohibited term", () => {
    expect(BASELINE_INCLUSIVE_LANGUAGE).toContain("victim");
  });

  it("lists special needs as a prohibited term", () => {
    expect(BASELINE_INCLUSIVE_LANGUAGE).toContain("special needs");
  });

  it("lists suffering from as a prohibited term", () => {
    expect(BASELINE_INCLUSIVE_LANGUAGE).toContain("suffering from");
  });

  it("lists confined to a wheelchair as a prohibited term", () => {
    expect(BASELINE_INCLUSIVE_LANGUAGE).toContain("confined to a wheelchair");
  });

  it("includes direct communication principles", () => {
    expect(BASELINE_INCLUSIVE_LANGUAGE).toContain(
      "Direct Communication Principles",
    );
  });

  it("includes assume competence section", () => {
    expect(BASELINE_INCLUSIVE_LANGUAGE).toContain("Assume Competence");
  });

  it("directs use of you and your for direct address", () => {
    expect(BASELINE_INCLUSIVE_LANGUAGE).toContain('"you" and "your"');
  });
});
