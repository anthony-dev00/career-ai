export interface CurriculumProgressEvent {
  type: "curriculum_progress";
  templateSlug: string;
  total: number;
  generated: number;
  skipped: number;
  failed: number;
  progressPercent: number;
  message: string;
}

export interface CurriculumLessonStatusEvent {
  type: "curriculum_lesson_status";
  templateSlug: string;
  unit: number;
  week: number;
  lesson: number;
  title: string;
  status:
    | "generating"
    | "validating"
    | "generating_images"
    | "generating_videos"
    | "converting"
    | "persisting"
    | "complete"
    | "error"
    | "warning"
    | "skipped";
  message: string;
  durationMs?: number;
}

export interface CurriculumCompleteEvent {
  type: "curriculum_complete";
  templateSlug: string;
  generated: number;
  skipped: number;
  failed: number;
  errors: Array<{ unit: number; week: number; lesson: number; error: string }>;
}

export type CurriculumStreamEvent =
  | CurriculumProgressEvent
  | CurriculumLessonStatusEvent
  | CurriculumCompleteEvent;

type Writer = { write: (data: unknown) => Promise<void> } | undefined;

export async function writeCurriculumEvent(
  writer: Writer,
  event: CurriculumStreamEvent,
): Promise<void> {
  if (!writer) return;
  await writer.write(event);
}
