import { describe, expect, it } from "vitest";

import { isPassing, scoreSubmission } from "@/lib/curriculum/scoring";
import type { ScorableQuestion, StudentAnswer } from "@/lib/curriculum/types";

function makeQuestion(
  id: string,
  correctOptionId: string,
  explanation: string | null = null,
): ScorableQuestion {
  return {
    id,
    options: [
      { id: `${id}-a`, text: "Option A", isCorrect: correctOptionId === `${id}-a` },
      { id: `${id}-b`, text: "Option B", isCorrect: correctOptionId === `${id}-b` },
      { id: `${id}-c`, text: "Option C", isCorrect: correctOptionId === `${id}-c` },
    ],
    explanation,
  };
}

const Q1 = makeQuestion("q1", "q1-a");
const Q2 = makeQuestion("q2", "q2-b");
const Q3 = makeQuestion("q3", "q3-c");
const Q4 = makeQuestion("q4", "q4-a");
const Q5 = makeQuestion("q5", "q5-b");

const FIVE_QUESTIONS = [Q1, Q2, Q3, Q4, Q5];

describe("scoreSubmission", () => {
  it("scores all correct answers as 100%", () => {
    const answers: StudentAnswer[] = [
      { questionId: "q1", selectedOptionId: "q1-a" },
      { questionId: "q2", selectedOptionId: "q2-b" },
      { questionId: "q3", selectedOptionId: "q3-c" },
      { questionId: "q4", selectedOptionId: "q4-a" },
      { questionId: "q5", selectedOptionId: "q5-b" },
    ];
    const result = scoreSubmission(FIVE_QUESTIONS, answers);
    expect(result.score).toBe(5);
    expect(result.total).toBe(5);
    expect(result.percentage).toBe(100);
    expect(result.results.every((r) => r.isCorrect)).toBe(true);
  });

  it("scores all wrong answers as 0%", () => {
    const answers: StudentAnswer[] = [
      { questionId: "q1", selectedOptionId: "q1-b" },
      { questionId: "q2", selectedOptionId: "q2-a" },
      { questionId: "q3", selectedOptionId: "q3-a" },
      { questionId: "q4", selectedOptionId: "q4-b" },
      { questionId: "q5", selectedOptionId: "q5-a" },
    ];
    const result = scoreSubmission(FIVE_QUESTIONS, answers);
    expect(result.score).toBe(0);
    expect(result.total).toBe(5);
    expect(result.percentage).toBe(0);
    expect(result.results.every((r) => !r.isCorrect)).toBe(true);
  });

  it("calculates 60% for 3 correct out of 5", () => {
    const answers: StudentAnswer[] = [
      { questionId: "q1", selectedOptionId: "q1-a" },
      { questionId: "q2", selectedOptionId: "q2-b" },
      { questionId: "q3", selectedOptionId: "q3-c" },
      { questionId: "q4", selectedOptionId: "q4-b" },
      { questionId: "q5", selectedOptionId: "q5-a" },
    ];
    const result = scoreSubmission(FIVE_QUESTIONS, answers);
    expect(result.score).toBe(3);
    expect(result.total).toBe(5);
    expect(result.percentage).toBe(60);
  });

  it("marks unanswered questions as incorrect with selectedOptionId ''", () => {
    const answers: StudentAnswer[] = [
      { questionId: "q1", selectedOptionId: "q1-a" },
    ];
    const result = scoreSubmission(FIVE_QUESTIONS, answers);
    expect(result.score).toBe(1);
    expect(result.total).toBe(5);
    expect(result.percentage).toBe(20);

    const unanswered = result.results.filter((r) => r.questionId !== "q1");
    expect(unanswered).toHaveLength(4);
    unanswered.forEach((r) => {
      expect(r.selectedOptionId).toBe("");
      expect(r.isCorrect).toBe(false);
    });
  });

  it("ignores answers for non-existent questions and keeps total at 5", () => {
    const answers: StudentAnswer[] = [
      { questionId: "q1", selectedOptionId: "q1-a" },
      { questionId: "q2", selectedOptionId: "q2-b" },
      { questionId: "q3", selectedOptionId: "q3-c" },
      { questionId: "q4", selectedOptionId: "q4-a" },
      { questionId: "q5", selectedOptionId: "q5-b" },
      { questionId: "q999", selectedOptionId: "q999-a" },
    ];
    const result = scoreSubmission(FIVE_QUESTIONS, answers);
    expect(result.total).toBe(5);
    expect(result.results).toHaveLength(5);
    expect(result.score).toBe(5);
  });

  it("returns empty result for an empty questions array", () => {
    const result = scoreSubmission([], []);
    expect(result).toEqual({ score: 0, total: 0, percentage: 0, results: [] });
  });

  it("marks all questions incorrect when answers array is empty", () => {
    const result = scoreSubmission(FIVE_QUESTIONS, []);
    expect(result.score).toBe(0);
    expect(result.total).toBe(5);
    expect(result.percentage).toBe(0);
    result.results.forEach((r) => {
      expect(r.isCorrect).toBe(false);
      expect(r.selectedOptionId).toBe("");
    });
  });

  it("passes the explanation field through to each result", () => {
    const questionWithExplanation = makeQuestion(
      "q1",
      "q1-a",
      "Because A is the correct answer.",
    );
    const result = scoreSubmission([questionWithExplanation], []);
    expect(result.results[0].explanation).toBe("Because A is the correct answer.");
  });

  it("includes null explanation when question has no explanation", () => {
    const result = scoreSubmission([makeQuestion("q1", "q1-a", null)], []);
    expect(result.results[0].explanation).toBeNull();
  });

  it("rounds 1/3 correct to 33.33%", () => {
    const answers: StudentAnswer[] = [
      { questionId: "q1", selectedOptionId: "q1-a" },
    ];
    const result = scoreSubmission([Q1, Q2, Q3], answers);
    expect(result.score).toBe(1);
    expect(result.total).toBe(3);
    expect(result.percentage).toBe(33.33);
  });

  it("rounds 2/3 correct to 66.67%", () => {
    const answers: StudentAnswer[] = [
      { questionId: "q1", selectedOptionId: "q1-a" },
      { questionId: "q2", selectedOptionId: "q2-b" },
    ];
    const result = scoreSubmission([Q1, Q2, Q3], answers);
    expect(result.score).toBe(2);
    expect(result.total).toBe(3);
    expect(result.percentage).toBe(66.67);
  });

  it("throws when a question has no correct option", () => {
    const broken: ScorableQuestion = {
      id: "bad",
      options: [
        { id: "bad-a", text: "Option A", isCorrect: false },
        { id: "bad-b", text: "Option B", isCorrect: false },
      ],
      explanation: null,
    };
    expect(() => scoreSubmission([broken], [])).toThrowError(
      'Question "bad" has 0 correct options, expected exactly 1',
    );
  });

  it("throws when a question has multiple correct options", () => {
    const broken: ScorableQuestion = {
      id: "bad",
      options: [
        { id: "bad-a", text: "Option A", isCorrect: true },
        { id: "bad-b", text: "Option B", isCorrect: true },
      ],
      explanation: null,
    };
    expect(() => scoreSubmission([broken], [])).toThrowError(
      'Question "bad" has 2 correct options, expected exactly 1',
    );
  });

  it("always returns the correctOptionId in results even when student is wrong", () => {
    const answers: StudentAnswer[] = [
      { questionId: "q1", selectedOptionId: "q1-b" },
      { questionId: "q2", selectedOptionId: "q2-a" },
    ];
    const result = scoreSubmission([Q1, Q2], answers);
    expect(result.results[0].correctOptionId).toBe("q1-a");
    expect(result.results[1].correctOptionId).toBe("q2-b");
    expect(result.results[0].isCorrect).toBe(false);
    expect(result.results[1].isCorrect).toBe(false);
  });
});

describe("isPassing", () => {
  it("returns true when percentage equals the threshold", () => {
    expect(isPassing(70, 70)).toBe(true);
  });

  it("returns false when percentage is just below the threshold", () => {
    expect(isPassing(69, 70)).toBe(false);
  });

  it("uses 70 as the default passing threshold", () => {
    expect(isPassing(70)).toBe(true);
    expect(isPassing(69)).toBe(false);
  });

  it("respects a custom threshold of 80", () => {
    expect(isPassing(80, 80)).toBe(true);
    expect(isPassing(79, 80)).toBe(false);
  });
});
