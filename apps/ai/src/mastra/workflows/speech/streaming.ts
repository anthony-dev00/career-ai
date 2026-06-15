import { speechWorkflowLogger } from "../../logger";

type Writer = { write: (data: unknown) => Promise<void> } | undefined;

export interface SpeechProgressEvent {
  event_type: "progress";
  stage: string;
  progress: number;
  message: string;
  data: {
    stage: string;
    progress: number;
    message: string;
    result?: Record<string, unknown>;
  };
  timestamp: string;
}

export interface SpeechSectionCompleteEvent {
  event_type: "section_complete";
  stage: string;
  progress: number;
  message: string;
  data: {
    stage: string;
    progress: number;
    message: string;
    completed_section: string;
    completed_sections: string[];
    total_sections: number;
    completed_count: number;
    failed_sections: string[];
    result?: Record<string, unknown>;
  };
  timestamp: string;
}

export interface SpeechFinalResultEvent {
  event_type: "final_result";
  stage: "completed";
  progress: 100;
  message: string;
  data: {
    stage: "completed";
    progress: 100;
    message: string;
    result: Record<string, unknown>;
  };
  timestamp: string;
}

export interface SpeechErrorEvent {
  event_type: "error";
  stage: string;
  progress: number;
  message: string;
  data: { error: string; message: string };
  timestamp: string;
}

function now(): string {
  return new Date().toISOString();
}

async function safeWrite(writer: Writer, event: unknown): Promise<void> {
  if (!writer) return;
  try {
    await writer.write(event);
  } catch (err) {
    speechWorkflowLogger.warn("writer.write failed (connection closed?)", { err });
  }
}

export async function writeSpeechProgress(
  writer: Writer,
  stage: string,
  progress: number,
  message: string,
  result?: Record<string, unknown>,
): Promise<void> {
  const event: SpeechProgressEvent = {
    event_type: "progress",
    stage,
    progress,
    message,
    data: { stage, progress, message, ...(result ? { result } : {}) },
    timestamp: now(),
  };
  await safeWrite(writer, event);
}

export async function writeSpeechSectionComplete(
  writer: Writer,
  opts: {
    completedSection: string;
    completedSections: string[];
    totalSections: number;
    completedCount: number;
    failedSections?: string[];
    progress: number;
    message: string;
    result?: Record<string, unknown>;
  },
): Promise<void> {
  const event: SpeechSectionCompleteEvent = {
    event_type: "section_complete",
    stage: opts.completedSection,
    progress: opts.progress,
    message: opts.message,
    data: {
      stage: opts.completedSection,
      progress: opts.progress,
      message: opts.message,
      completed_section: opts.completedSection,
      completed_sections: opts.completedSections,
      total_sections: opts.totalSections,
      completed_count: opts.completedCount,
      failed_sections: opts.failedSections ?? [],
      ...(opts.result ? { result: opts.result } : {}),
    },
    timestamp: now(),
  };
  await safeWrite(writer, event);
}

export async function writeSpeechFinalResult(
  writer: Writer,
  result: Record<string, unknown>,
  message = "Speech analysis completed successfully",
): Promise<void> {
  const event: SpeechFinalResultEvent = {
    event_type: "final_result",
    stage: "completed",
    progress: 100,
    message,
    data: { stage: "completed", progress: 100, message, result },
    timestamp: now(),
  };
  await safeWrite(writer, event);
}

export async function writeSpeechError(
  writer: Writer,
  error: string,
  stage = "error",
): Promise<void> {
  const event: SpeechErrorEvent = {
    event_type: "error",
    stage,
    progress: 0,
    message: error,
    data: { error, message: error },
    timestamp: now(),
  };
  await safeWrite(writer, event);
}
