/**
 * SSE event helpers for the CV analysis workflow.
 *
 * Events are written via writer.write() — Inngest Realtime delivers them
 * directly to the frontend. The Python service SSE bus is no longer used.
 */

import { cvWorkflowLogger } from "../../logger";

type Writer = { write: (data: unknown) => Promise<void> } | undefined;

export interface CvProgressEvent {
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

export interface CvSectionCompleteEvent {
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

export interface CvFinalResultEvent {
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

export interface CvErrorEvent {
  event_type: "error";
  stage: string;
  progress: number;
  message: string;
  data: { error: string; message: string };
  timestamp: string;
}

export type CvStreamEvent =
  | CvProgressEvent
  | CvSectionCompleteEvent
  | CvFinalResultEvent
  | CvErrorEvent;

function now(): string {
  return new Date().toISOString();
}

async function safeWrite(writer: Writer, event: unknown): Promise<void> {
  if (!writer) return;
  try {
    await writer.write(event);
  } catch (err) {
    cvWorkflowLogger.warn("writer.write failed (connection closed?)", { err });
  }
}

export async function writeCvProgress(
  writer: Writer,
  stage: string,
  progress: number,
  message: string,
  result?: Record<string, unknown>,
): Promise<void> {
  const event: CvProgressEvent = {
    event_type: "progress",
    stage,
    progress,
    message,
    data: { stage, progress, message, ...(result ? { result } : {}) },
    timestamp: now(),
  };
  await safeWrite(writer, event);
}

export async function writeCvSectionComplete(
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
  const event: CvSectionCompleteEvent = {
    event_type: "section_complete",
    stage: "analyzing_sections",
    progress: opts.progress,
    message: opts.message,
    data: {
      stage: "analyzing_sections",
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

export async function writeCvFinalResult(
  writer: Writer,
  result: Record<string, unknown>,
  message = "CV analysis completed successfully",
): Promise<void> {
  const event: CvFinalResultEvent = {
    event_type: "final_result",
    stage: "completed",
    progress: 100,
    message,
    data: { stage: "completed", progress: 100, message, result },
    timestamp: now(),
  };
  await safeWrite(writer, event);
}

export async function writeCvError(
  writer: Writer,
  error: string,
  stage = "error",
): Promise<void> {
  const event: CvErrorEvent = {
    event_type: "error",
    stage,
    progress: 0,
    message: error,
    data: { error, message: error },
    timestamp: now(),
  };
  await safeWrite(writer, event);
}
