import type { InterviewRoleType } from "@/types/interview";

export const INTERVIEW_TRANSCRIPT_EXACT_DUPLICATE_WINDOW_MS = 2 * 60 * 1000;
export const INTERVIEW_TRANSCRIPT_MERGE_WINDOW_MS = 45_000;

type TranscriptCandidate = {
  role: InterviewRoleType;
  text: string;
  createdAt: string | Date;
};

type TranscriptDecision =
  | { action: "append"; text: string }
  | { action: "ignore"; text: string }
  | { action: "update"; text: string };

export function normalizeInterviewTranscriptText(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

function toTimestamp(value: string | Date): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime();
}

function isWithinWindow(
  from: string | Date,
  to: string | Date,
  windowMs: number,
): boolean {
  const fromTs = toTimestamp(from);
  const toTs = toTimestamp(to);
  return Number.isFinite(fromTs) && Number.isFinite(toTs)
    ? Math.abs(toTs - fromTs) <= windowMs
    : false;
}

function toWords(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^a-z0-9]+/i)
    .filter((word) => word.length > 1);
}

function countSharedPrefixWords(left: string[], right: string[]) {
  const limit = Math.min(left.length, right.length);
  let count = 0;
  for (let index = 0; index < limit; index += 1) {
    if (left[index] !== right[index]) {
      break;
    }
    count += 1;
  }
  return count;
}

function countSharedSuffixWords(left: string[], right: string[]) {
  const limit = Math.min(left.length, right.length);
  let count = 0;
  for (let offset = 1; offset <= limit; offset += 1) {
    if (left[left.length - offset] !== right[right.length - offset]) {
      break;
    }
    count += 1;
  }
  return count;
}

function overlapRatio(left: string[], right: string[]) {
  const leftSet = new Set(left);
  const rightSet = new Set(right);
  const smallerSize = Math.min(leftSet.size, rightSet.size);
  if (smallerSize === 0) {
    return 0;
  }

  let shared = 0;
  for (const token of leftSet) {
    if (rightSet.has(token)) {
      shared += 1;
    }
  }
  return shared / smallerSize;
}

export function shouldMergeInterviewTranscriptTexts(
  existingText: string,
  incomingText: string,
): boolean {
  const current = normalizeInterviewTranscriptText(existingText);
  const next = normalizeInterviewTranscriptText(incomingText);

  if (!current || !next) {
    return false;
  }

  if (current === next) {
    return true;
  }

  const longer = current.length >= next.length ? current : next;
  const shorter = current.length < next.length ? current : next;
  if (longer.includes(shorter)) {
    return true;
  }

  const currentWords = toWords(current);
  const nextWords = toWords(next);
  const sharedPrefixWords = countSharedPrefixWords(currentWords, nextWords);
  if (sharedPrefixWords >= 5) {
    return true;
  }

  const sharedSuffixWords = countSharedSuffixWords(currentWords, nextWords);
  if (sharedSuffixWords >= 6) {
    return true;
  }

  if (
    shorter.length >= 48 &&
    shorter.split(" ").length >= 8 &&
    overlapRatio(currentWords, nextWords) >= 0.72
  ) {
    return true;
  }

  return false;
}

export function choosePreferredInterviewTranscriptText(
  existingText: string,
  incomingText: string,
): string {
  const current = normalizeInterviewTranscriptText(existingText);
  const next = normalizeInterviewTranscriptText(incomingText);

  if (!current) {
    return next;
  }
  if (!next) {
    return current;
  }
  if (current === next) {
    return current;
  }
  if (next.includes(current)) {
    return next;
  }
  if (current.includes(next)) {
    return current;
  }
  return next.length >= current.length ? next : current;
}

export function getInterviewTranscriptDecision(
  latest: TranscriptCandidate | null,
  incoming: TranscriptCandidate,
): TranscriptDecision {
  const normalizedIncoming = normalizeInterviewTranscriptText(incoming.text);
  if (!normalizedIncoming) {
    return { action: "ignore", text: normalizedIncoming };
  }

  if (!latest) {
    return { action: "append", text: normalizedIncoming };
  }

  const normalizedLatest = normalizeInterviewTranscriptText(latest.text);
  if (latest.role !== incoming.role) {
    return { action: "append", text: normalizedIncoming };
  }

  if (
    normalizedLatest === normalizedIncoming &&
    isWithinWindow(
      latest.createdAt,
      incoming.createdAt,
      INTERVIEW_TRANSCRIPT_EXACT_DUPLICATE_WINDOW_MS,
    )
  ) {
    return { action: "ignore", text: normalizedLatest };
  }

  if (
    !isWithinWindow(
      latest.createdAt,
      incoming.createdAt,
      INTERVIEW_TRANSCRIPT_MERGE_WINDOW_MS,
    )
  ) {
    return { action: "append", text: normalizedIncoming };
  }

  if (!shouldMergeInterviewTranscriptTexts(normalizedLatest, normalizedIncoming)) {
    return { action: "append", text: normalizedIncoming };
  }

  const preferredText = choosePreferredInterviewTranscriptText(
    normalizedLatest,
    normalizedIncoming,
  );

  if (preferredText === normalizedLatest) {
    return { action: "ignore", text: preferredText };
  }

  return { action: "update", text: preferredText };
}
