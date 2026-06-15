/**
 * Analytics PDF export — print service smoke tests.
 *
 * Hits the print service directly (no web app, no DB).
 * Requires the print service running on PRINT_APP_URL (default :3200).
 *
 * Run standalone:
 *   PRINT_SECRET=dev-local-secret-for-testing-only-32chars \
 *   PRINT_APP_URL=http://localhost:3200 \
 *   pnpm exec playwright test test/print/e2e/analytics-pdf.spec.ts --project=chromium
 */
import { expect, test } from "@playwright/test";

const PRINT_SECRET =
  process.env.PRINT_SECRET ??
  process.env.THORNEAI_SECRET ??
  "dev-local-secret-for-testing-only-32chars";

const PRINT_BASE_URL = process.env.PRINT_APP_URL ?? "http://localhost:3200";
const PDF_ENDPOINT = `${PRINT_BASE_URL}/api/curriculum/analytics-report/pdf`;

const BASE_HEADERS = { "Content-Type": "application/json" } as const;
const HEADERS = { ...BASE_HEADERS, "x-print-secret": PRINT_SECRET };
const MIN_PDF_BYTES = 4_000;

// Minimal valid payloads per section
const PAYLOADS: Record<string, unknown> = {
  overview: {
    totalStudents: 10,
    totalTeachers: 2,
    totalClasses: 3,
    pendingInvites: 1,
    atRiskCount: 2,
    avgCompletionPercent: 68,
  },
  classes: [
    {
      className: "Career Readiness",
      teacherName: "Ms. Smith",
      studentCount: 10,
      completionPercent: 72,
      quizAvgPercent: 80,
      testAvgPercent: 75,
      atRiskCount: 1,
    },
  ],
  teachers: [
    {
      name: "Ms. Smith",
      email: "smith@school.edu",
      classCount: 2,
      totalStudents: 20,
      avgStudentCompletion: 72,
    },
  ],
  students: [
    {
      name: "Alex Johnson",
      email: "alex@school.edu",
      className: "Career Readiness",
      teacherName: "Ms. Smith",
      completionPercent: 55,
      quizAvgPercent: 60,
      testAvgPercent: null,
      riskFlags: ["low-completion"],
      lastActiveAt: "2026-05-10T10:00:00Z",
    },
  ],
  "at-risk": [
    {
      name: "Alex Johnson",
      email: "alex@school.edu",
      className: "Career Readiness",
      teacherName: "Ms. Smith",
      completionPercent: 42,
      quizAvgPercent: 50,
      testAvgPercent: null,
      riskFlags: ["low-completion", "inactive-7d"],
      lastActiveAt: "2026-05-07T10:00:00Z",
    },
  ],
  engagement: {
    dailyActive: [
      { date: "2026-05-10", count: 12 },
      { date: "2026-05-11", count: 0 },
      { date: "2026-05-12", count: 19 },
    ],
    toolUsage: [
      { toolType: "AI_INTERVIEW", sessionCount: 48 },
      { toolType: "SPEECH_COACH", sessionCount: 31 },
    ],
  },
  credits: {
    creditsTotal: 10000,
    creditsUsed: 8700,
    creditsRemaining: 1300,
    bonusCredits: 500,
    dailySpend: [
      { date: "2026-05-12", count: 410 },
      { date: "2026-05-14", count: 290 },
    ],
  },
};

test.describe("Analytics PDF — print service", () => {
  test.setTimeout(90_000);

  for (const [section, data] of Object.entries(PAYLOADS)) {
    test(`${section} section returns a valid PDF`, async ({ request }) => {
      const res = await request.post(PDF_ENDPOINT, {
        headers: HEADERS,
        data: { section, data },
      });

      expect(res.status()).toBe(200);
      expect(res.headers()["content-type"]).toContain("application/pdf");

      const body = await res.body();
      // PDF magic bytes: %PDF
      expect(body.subarray(0, 4).toString()).toBe("%PDF");
      expect(body.length).toBeGreaterThan(MIN_PDF_BYTES);
    });
  }

  test("assessments section is rejected (removed — no data source)", async ({
    request,
  }) => {
    const res = await request.post(PDF_ENDPOINT, {
      headers: HEADERS,
      data: { section: "assessments", data: {} },
    });

    expect(res.status()).toBe(400);
  });

  test("missing print secret returns 401", async ({ request }) => {
    const res = await request.post(PDF_ENDPOINT, {
      headers: BASE_HEADERS,
      data: { section: "overview", data: {} },
    });

    expect(res.status()).toBe(401);
  });
});
