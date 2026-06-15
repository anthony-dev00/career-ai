const SCORE_FIELDS = [
  "contentScore",
  "technicalDepthScore",
  "behavioralStructureScore",
  "seniorityScore",
  "concisenessScore",
  "relevanceScore",
  "communicationClarityScore",
  "confidenceScore",
] as const;

export type ScoreField = (typeof SCORE_FIELDS)[number];

export const SCORE_LABELS: Record<ScoreField, string> = {
  contentScore: "Content",
  technicalDepthScore: "Technical depth",
  behavioralStructureScore: "Behavioral structure",
  seniorityScore: "Seniority signal",
  concisenessScore: "Conciseness",
  relevanceScore: "Relevance",
  communicationClarityScore: "Communication clarity",
  confidenceScore: "Confidence & tone",
};

export type ScoreSnapshot = Partial<Record<ScoreField, number | null>> & {
  createdAt?: Date | string | null;
};

export type ScoreAverages = Record<ScoreField, number | null>;

function isValidNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function computeScoreAverages(scores: ScoreSnapshot[]): ScoreAverages {
  const totals: Record<ScoreField, { sum: number; count: number }> = SCORE_FIELDS.reduce(
    (acc, field) => ({ ...acc, [field]: { sum: 0, count: 0 } }),
    {} as Record<ScoreField, { sum: number; count: number }>,
  );

  scores.forEach((snapshot) => {
    SCORE_FIELDS.forEach((field) => {
      const value = snapshot[field];
      if (isValidNumber(value)) {
        totals[field].sum += value;
        totals[field].count += 1;
      }
    });
  });

  return SCORE_FIELDS.reduce((acc, field) => {
    const { sum, count } = totals[field];
    acc[field] = count > 0 ? parseFloat((sum / count).toFixed(1)) : null;
    return acc;
  }, {} as ScoreAverages);
}

export function computeSnapshotAverage(snapshot: ScoreSnapshot): number | null {
  let sum = 0;
  let count = 0;
  SCORE_FIELDS.forEach((field) => {
    const value = snapshot[field];
    if (isValidNumber(value)) {
      sum += value;
      count += 1;
    }
  });
  return count > 0 ? parseFloat((sum / count).toFixed(1)) : null;
}

export function computeOverallAverage(averages: ScoreAverages): number | null {
  let sum = 0;
  let count = 0;
  SCORE_FIELDS.forEach((field) => {
    const value = averages[field];
    if (isValidNumber(value)) {
      sum += value;
      count += 1;
    }
  });
  return count > 0 ? parseFloat((sum / count).toFixed(1)) : null;
}

export function buildScoreTimeline(scores: ScoreSnapshot[]) {
  return scores.map((score, index) => {
    const createdAt =
      score.createdAt instanceof Date
        ? score.createdAt
        : score.createdAt
        ? new Date(score.createdAt)
        : new Date();
    return {
      index: index + 1,
      label: `Q${index + 1}`,
      overall: computeSnapshotAverage(score),
      createdAt: createdAt.toISOString(),
    };
  });
}
