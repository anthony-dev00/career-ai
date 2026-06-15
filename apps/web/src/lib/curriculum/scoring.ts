import type {
  QuestionResult,
  ScorableQuestion,
  ScoringResult,
  StudentAnswer,
} from "@/lib/curriculum/types";

export function scoreSubmission(
  questions: ScorableQuestion[],
  answers: StudentAnswer[],
): ScoringResult {
  const answerMap = new Map<string, string>(
    answers.map((a) => [a.questionId, a.selectedOptionId]),
  );

  const results: QuestionResult[] = [];
  let correctCount = 0;
  const total = questions.length;

  for (const question of questions) {
    const selectedOptionId = answerMap.get(question.id) ?? "";
    const correctOptions = question.options.filter((opt) => opt.isCorrect);
    if (correctOptions.length !== 1) {
      throw new Error(
        `Question "${question.id}" has ${correctOptions.length} correct options, expected exactly 1`,
      );
    }
    const correctOptionId = correctOptions[0].id;
    const isCorrect =
      selectedOptionId !== "" && selectedOptionId === correctOptionId;

    if (isCorrect) correctCount++;

    results.push({
      questionId: question.id,
      selectedOptionId,
      correctOptionId,
      isCorrect,
      explanation: question.explanation,
    });
  }

  const percentage =
    total > 0 ? Math.round((correctCount / total) * 10000) / 100 : 0;

  return { score: correctCount, total, percentage, results };
}

export function isPassing(
  percentage: number,
  passingThreshold: number = 70,
): boolean {
  return percentage >= passingThreshold;
}
