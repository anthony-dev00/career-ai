/**
 * Template metadata structure for curriculum generation.
 * Each JSON file in data/curriculum/templates/ conforms to this shape.
 * The generator reads this to know what lessons to produce.
 */
export interface CurriculumTemplateSeedData {
  curriculum: {
    name: string;
    slug: string;
    description: string;
    modelType: "FOUR_WEEK" | "SIX_WEEK" | "NINE_WEEK" | "FIFTY_TWO_WEEK" | "ONE_SEMESTER" | "TWO_SEMESTER";
    totalWeeks: number;
    familySlug: string;          // "36-weeks", "52-weeks", etc.
    daysPerWeek: number;         // 2-6
    minutesPerSession?: number;
    iddMode?: boolean;           // IDD language toggle
  };
  units: CurriculumUnitSeed[];
}

export interface CurriculumUnitSeed {
  name: string;
  description: string;
  order: number;
  toolType: "NONE" | "CV_ANALYSIS" | "AI_INTERVIEW" | "SPEECH_COACH" | "WORK_SIMULATION" | "ALL";
  teksCode: string;
  teksDescription: string;
  weeks: CurriculumWeekSeed[];
}

export interface CurriculumWeekSeed {
  weekNumber: number;
  title: string;
  description: string;
  lessons: CurriculumLessonSeed[];
}

export interface CurriculumLessonSeed {
  order: number;
  title: string;
  objective: string;
  teksCode: string;
  teksObjective: string;
  topic: string;
  vocabulary: string[];
  durationMinutes?: number;
  reflectionPrompt?: string;
}

/** Supported grade levels (6-12). */
export type GradeLevel = 6 | 7 | 8 | 9 | 10 | 11 | 12;

/** Shape of the JSON artifact written per lesson after generation. */
export interface CurriculumLessonArtifact {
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
    familySlug: string;
    daysPerWeek: number;
    iddMode: boolean;
    /** Aggregate duration of resolved YouTube videos (minutes). 0 when no
     *  VIDEO directives were emitted or all lookups failed. */
    videoDurationMinutes?: number;
  };
  instructionContent: unknown[]; // Plate.js Descendant[]
}

/** Flat representation of a single lesson for workflow processing. */
export interface LessonGenerationInput {
  templateSlug: string;
  grade: number;
  version: number;
  unitOrder: number;
  unitName: string;
  weekNumber: number;
  weekTitle: string;
  lessonOrder: number;
  title: string;
  objective: string;
  teksCode: string;
  teksObjective: string;
  topic: string;
  vocabulary: string[];
  durationMinutes: number;
  reflectionPrompt: string;
  toolType: string;
  force: boolean;
  familySlug: string;
  daysPerWeek: number;
  iddMode: boolean;
  teksContext?: string;         // injected by RAG step
}
