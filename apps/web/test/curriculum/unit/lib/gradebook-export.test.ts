import { describe, expect, it } from "vitest";

import {
  computeGradebookRows,
  gradebookToCsv,
} from "@/lib/curriculum/gradebook-export";

describe("computeGradebookRows", () => {
  it("computes per-unit lesson % and overall", () => {
    const units = [
      {
        id: "u1",
        name: "Unit 1",
        lessonIds: ["l1", "l2"],
        quizIds: ["q1"],
        testIds: ["t1"],
      },
    ];
    const students = [
      { userId: "s1", name: "Ada", email: "ada@test.com" },
    ];
    const rows = computeGradebookRows(
      units,
      students,
      [{ userId: "s1", classLessonId: "l1" }],
      [{ userId: "s1", classQuizId: "q1", score: 80 }],
      [{ userId: "s1", classTestId: "t1", score: 90 }],
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].units[0].lessonCompletionPercent).toBe(50);
    expect(rows[0].units[0].quizAveragePercent).toBe(80);
    expect(rows[0].units[0].testBestPercent).toBe(90);
    expect(rows[0].overallLessonPercent).toBe(50);
  });
});

describe("gradebookToCsv", () => {
  it("includes header and student row", () => {
    const csv = gradebookToCsv(
      "My Class",
      [
        {
          userId: "s1",
          name: "Ada",
          email: "ada@test.com",
          units: [
            {
              unitId: "u1",
              unitName: "U1",
              lessonCompletionPercent: 50,
              quizAveragePercent: 80,
              testBestPercent: 90,
            },
          ],
          overallLessonPercent: 50,
          journalCount: 0,
          planCount: 0,
          toolScoreAvg: null,
          peerReviewsReceived: 0,
        },
      ],
      null,
      null,
    );
    expect(csv).toContain("# Class: My Class");
    expect(csv).toContain("Ada");
    expect(csv).toContain("ada@test.com");
    expect(csv).toContain("50");
  });
});
