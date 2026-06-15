/**
 * Shared types for seed modules.
 * Matches the JSON artifact shapes written by the generation pipeline.
 */

export interface CliOptions {
  template: string | null;
  grade: number | null;
  version: number | null;
  dryRun: boolean;
  force: boolean;
}

export interface TemplateJson {
  curriculum: {
    name: string;
    slug: string;
    description: string;
    modelType: string;
    totalWeeks: number;
  };
  units: Array<{
    name: string;
    description: string;
    order: number;
    toolType: string;
    teksCode: string;
    teksDescription: string;
    weeks: Array<{
      weekNumber: number;
      title: string;
      description: string;
      lessons: unknown[];
    }>;
  }>;
}

export interface LessonArtifact {
  metadata: {
    templateSlug: string;
    grade: number;
    version: number;
    unit: number;
    week: number;
    lesson: number;
    title: string;
    objective: string;
    teksCode: string;
    teksObjective: string;
    vocabulary: string[];
    reflectionPrompt: string;
    toolType: string;
    durationMinutes: number;
  };
  instructionContent: unknown[];
  rawMarkdown: string;
}

export interface QuizArtifact {
  metadata: {
    templateSlug: string;
    grade: number;
    version: number;
    unitOrder: number;
    weekNumber: number;
    type: "quiz" | "test";
    title: string;
  };
  questions: Array<{
    questionText: string;
    options: Array<{ text: string; correct: boolean }>;
    explanation: string;
    teksCode: string;
  }>;
}

export interface VersionDir {
  slug: string;
  grade: number;
  version: number;
  path: string;
}
