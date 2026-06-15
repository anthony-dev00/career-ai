import { describe, it, expect } from "vitest";
import {
  buildLessonSystemPrompt,
  buildLessonUserPrompt,
} from "../lesson-prompt";
import type { LessonGenerationInput } from "../types";

const SAMPLE_INPUT: LessonGenerationInput = {
  templateSlug: "36-week-teks-career-readiness-starter",
  grade: 9,
  version: 1,
  unitOrder: 1,
  unitName: "Career Foundation & Goal Setting",
  weekNumber: 1,
  weekTitle: "Self-Discovery: Strengths & Interests",
  lessonOrder: 1,
  title: "Understanding Your Strengths and Interests",
  objective:
    "Students will identify their top 3 personal strengths and career interests.",
  teksCode: "§127.1(c)(1)(A)",
  teksObjective:
    "Identify personal strengths, interests, and aptitudes as they relate to career development.",
  topic:
    "Personal strengths identification, self-assessment methods, and connecting strengths to career paths",
  vocabulary: [
    "Strengths",
    "Interests",
    "Self-assessment",
    "Career cluster",
    "Transferable skills",
  ],
  durationMinutes: 60,
  reflectionPrompt: "What are three strengths you discovered about yourself?",
  toolType: "NONE",
  force: false,
  familySlug: "36-weeks",
  daysPerWeek: 2,
  iddMode: false,
};

describe("buildLessonSystemPrompt", () => {
  it("includes grade-specific guidance for middle school", () => {
    const prompt = buildLessonSystemPrompt(6);
    expect(prompt).toContain("Grade 6");
    expect(prompt).toContain("middle school");
  });

  it("includes grade-specific guidance for early high school", () => {
    const prompt = buildLessonSystemPrompt(9);
    expect(prompt).toContain("Grade 9");
    expect(prompt).toContain("early high school");
  });

  it("includes grade-specific guidance for upper high school", () => {
    const prompt = buildLessonSystemPrompt(12);
    expect(prompt).toContain("Grade 12");
    expect(prompt).toContain("upper high school");
  });

  it("includes all required section names", () => {
    const prompt = buildLessonSystemPrompt(9);
    expect(prompt).toContain("## Introduction");
    expect(prompt).toContain("## Key Concepts");
    expect(prompt).toContain("## Vocabulary Spotlight");
    expect(prompt).toContain("## Activity");
    expect(prompt).toContain("## Real-World Connection");
    expect(prompt).toContain("## Summary");
  });

  it("includes word count range", () => {
    const prompt = buildLessonSystemPrompt(9);
    expect(prompt).toContain("2125");
    expect(prompt).toContain("3500");
  });

  it("allows markdown tables", () => {
    const prompt = buildLessonSystemPrompt(9);
    expect(prompt).toContain("markdown tables");
  });

  it("prohibits TEKS references in lesson body", () => {
    const prompt = buildLessonSystemPrompt(9);
    expect(prompt).toContain(
      "Do NOT mention TEKS codes, standard numbers, or any TEKS references in the lesson body",
    );
  });

  it("requires rich formatting elements", () => {
    const prompt = buildLessonSystemPrompt(9);
    expect(prompt).toContain("Bold");
    expect(prompt).toContain("Italicize");
    expect(prompt).toContain("### subheadings");
    expect(prompt).toContain("blockquote callouts");
  });

  // ─── New: Platform tool tests ──────────────────────────────────

  it("includes MyThorneAI platform description", () => {
    const prompt = buildLessonSystemPrompt(9);
    expect(prompt).toContain("MyThorneAI");
    expect(prompt).toContain("all-in-one career readiness platform");
  });

  it("describes all 11 platform tools", () => {
    const prompt = buildLessonSystemPrompt(9);
    expect(prompt).toContain("Student Journal");
    expect(prompt).toContain("Self-Assessment");
    expect(prompt).toContain("Goal & Plan Builder");
    expect(prompt).toContain("Career Explorer");
    expect(prompt).toContain("Activity Timer");
    expect(prompt).toContain("Financial Calculator");
    expect(prompt).toContain("Peer Review");
    expect(prompt).toContain("CV Analysis & Builder");
    expect(prompt).toContain("Speech Coach");
    expect(prompt).toContain("AI Interview");
    expect(prompt).toContain("Work Simulation");
  });

  it("prohibits external tools and websites", () => {
    const prompt = buildLessonSystemPrompt(9);
    expect(prompt).toContain("NEVER");
    expect(prompt).toContain("pen, paper, notebook");
    expect(prompt).toContain("external websites");
    expect(prompt).toContain("BLS.gov");
    expect(prompt).toContain("LinkedIn");
  });

  it("includes activity directive syntax instructions", () => {
    const prompt = buildLessonSystemPrompt(9);
    expect(prompt).toContain(":::activity-step");
    expect(prompt).toContain(":::tool-launch");
    expect(prompt).toContain("widget=");
    expect(prompt).toContain("3-5");
  });

  it("requires directive blocks in Activity section", () => {
    const prompt = buildLessonSystemPrompt(9);
    expect(prompt).toContain(
      "Activity section MUST use `:::activity-step` directive blocks",
    );
  });

  it("includes IDD writing rules when iddMode is true", () => {
    const prompt = buildLessonSystemPrompt(10, true);
    expect(prompt).toContain("15 words");
    expect(prompt).toContain("3 sentences");
    expect(prompt).toContain("1500-2450 words");
  });

  it("system prompt for normal mode includes the VIDEO directive section", () => {
    const sp = buildLessonSystemPrompt(10, false);
    expect(sp).toContain("YouTube Video — HIGH PRIORITY");
    expect(sp).toContain("<!-- VIDEO:");
  });

  it("system prompt for IDD mode includes the VIDEO directive section", () => {
    const sp = buildLessonSystemPrompt(10, true);
    expect(sp).toContain("YouTube Video — HIGH PRIORITY");
  });

  it("includes baseline inclusive language in standard mode", () => {
    const prompt = buildLessonSystemPrompt(10, false);
    expect(prompt).toContain("person with a disability");
  });
});

describe("buildLessonUserPrompt", () => {
  it("includes the lesson title", () => {
    const prompt = buildLessonUserPrompt(SAMPLE_INPUT);
    expect(prompt).toContain("Understanding Your Strengths and Interests");
  });

  it("includes the grade level", () => {
    const prompt = buildLessonUserPrompt(SAMPLE_INPUT);
    expect(prompt).toContain("Grade Level:** 9");
  });

  it("includes the TEKS code with do-not-mention instruction", () => {
    const prompt = buildLessonUserPrompt(SAMPLE_INPUT);
    expect(prompt).toContain("§127.1(c)(1)(A)");
    expect(prompt).toContain("DO NOT mention this in the lesson body");
    expect(prompt).toContain("Identify personal strengths");
  });

  it("includes all vocabulary terms", () => {
    const prompt = buildLessonUserPrompt(SAMPLE_INPUT);
    for (const term of SAMPLE_INPUT.vocabulary) {
      expect(prompt).toContain(term);
    }
  });

  it("includes the topic", () => {
    const prompt = buildLessonUserPrompt(SAMPLE_INPUT);
    expect(prompt).toContain("self-assessment methods");
  });

  it("includes tool-launch directive instruction when toolType is not NONE", () => {
    const inputWithTool = { ...SAMPLE_INPUT, toolType: "CV_ANALYSIS" };
    const prompt = buildLessonUserPrompt(inputWithTool);
    expect(prompt).toContain("CV_ANALYSIS");
    expect(prompt).toContain(":::tool-launch");
  });

  it("does not include tool-launch instruction when toolType is NONE", () => {
    const prompt = buildLessonUserPrompt(SAMPLE_INPUT);
    expect(prompt).not.toContain(":::tool-launch");
  });

  it("includes teksContext in user prompt when provided", () => {
    const input = { ...SAMPLE_INPUT, teksContext: "§127.4(c)(1)(A): Employability skills" };
    const prompt = buildLessonUserPrompt(input);
    expect(prompt).toContain("TEKS Context");
    expect(prompt).toContain("Employability skills");
  });

  it("does not include teksContext when not provided", () => {
    const prompt = buildLessonUserPrompt(SAMPLE_INPUT);
    expect(prompt).not.toContain("TEKS Context");
  });
});
