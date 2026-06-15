/**
 * Phase 7: Student dashboard filler data (development only).
 *
 * Seeds CV, speech, simulation, and interview sessions for each mock student
 * so the student dashboard renders fully populated instead of empty/zero state.
 * Also ensures UserProfile (onboarding completed) and CreditWallet exist per student.
 *
 * Idempotent: skips any student that already has interview sessions seeded.
 * Safe to re-run after Phase 5 (seedUsers) has created mock students.
 */

interface Career {
  cluster: string;
  role: string;
}

export interface SeedStudentDashboardResult {
  students: number;
  sessions: number;
}

// ─── Constants ──────────────────────────────────────────────────────────────

const CAREER_PROFILES: Career[] = [
  { cluster: "Technology", role: "Software Engineer" },
  { cluster: "Finance", role: "Financial Analyst" },
  { cluster: "Healthcare", role: "Medical Assistant" },
  { cluster: "Business Management", role: "Project Manager" },
];

// Rotating interview types across sessions so donut chart is populated with all 4 segments
const INTERVIEW_TYPES = [
  "Behavioral",
  "Technical",
  "Case Study",
  "Situational",
  "Behavioral",
  "Technical",
  "Case Study",
  "Situational",
];

// Interview scores trend upward week over week (0–100 scale, oldest → newest)
const WEEKLY_INTERVIEW_SCORES = [62, 65, 68, 70, 72, 75, 78, 82];

// Weeks back for each of the 8 interview sessions
const INTERVIEW_DAYS_BACK = [49, 42, 35, 28, 21, 14, 7, 0];

// ─── Helpers ─────────────────────────────────────────────────────────────────

function daysAgo(n: number): Date {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000);
}

// ─── Main export ─────────────────────────────────────────────────────────────

export async function seedStudentDashboard(
  prisma: any,
): Promise<SeedStudentDashboardResult> {
  const NODE_ENV = process.env.NODE_ENV;
  if (NODE_ENV !== "development") {
    return { students: 0, sessions: 0 };
  }

  const org = await prisma.organization.findFirst({
    where: { slug: "test-org" },
    select: { id: true },
  });
  if (!org) {
    throw new Error(
      "test-org organization not found. Run Phase 5 (seedUsers) first.",
    );
  }

  // Locate all mock student accounts created by Phase 5
  const allUsers = await prisma.user.findMany({
    where: { email: { endsWith: "@local.dev" } },
    select: { id: true, email: true },
    orderBy: { email: "asc" },
  });
  const mockStudents: Array<{ id: string; email: string }> = allUsers.filter(
    (u: { id: string; email: string }) =>
      /^student\d+@local\.dev$/.test(u.email),
  );

  let seededCount = 0;
  let totalSessions = 0;

  const forceMode = process.argv.slice(2).includes("--force");

  for (let i = 0; i < mockStudents.length; i++) {
    const student = mockStudents[i];
    const career = CAREER_PROFILES[i % CAREER_PROFILES.length];

    const existingCount = await prisma.interviewSession.count({
      where: { userId: student.id, organizationId: org.id },
    });

    if (existingCount > 0) {
      if (!forceMode) {
        console.log(
          `  [dashboard] ✓ Skipping ${student.email} (already seeded — use --force to rebuild)`,
        );
        continue;
      }
      await prisma.interviewSession.deleteMany({
        where: { userId: student.id, organizationId: org.id },
      });
      await prisma.speechCoachSession.deleteMany({
        where: { userId: student.id, organizationId: org.id },
      });
      await prisma.simulationSession.deleteMany({
        where: { userId: student.id, organizationId: org.id },
      });
      await prisma.cVAnalysisSession.deleteMany({
        where: { userId: student.id, organizationId: org.id },
      });
      console.log(`  [dashboard] ↺ Rebuilding ${student.email}`);
    }

    await seedStudentProfile(prisma, student.id);

    const [cvCount, speechCount, simCount, interviewCount] = await Promise.all([
      seedCvSessions(prisma, student.id, org.id, career),
      seedSpeechSessions(prisma, student.id, org.id, career, i),
      seedSimulationSessions(prisma, student.id, org.id, career),
      seedInterviewSessions(prisma, student.id, org.id, career, i),
    ]);

    const count = cvCount + speechCount + simCount + interviewCount;
    totalSessions += count;
    seededCount++;

    console.log(
      `  [dashboard] ✓ ${student.email} (${career.cluster}): ${cvCount} CV, ${speechCount} speech, ${simCount} sim, ${interviewCount} interview`,
    );
  }

  return { students: seededCount, sessions: totalSessions };
}

// ─── Profile + wallet ────────────────────────────────────────────────────────

async function seedStudentProfile(
  prisma: any,
  userId: string,
): Promise<void> {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfNextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);

  await prisma.userProfile.upsert({
    where: { userId },
    create: {
      userId,
      onboardingCompleted: true,
      onboardingCompletedAt: daysAgo(60),
    },
    update: { onboardingCompleted: true },
  });

  // CreditWallet.userId has a @unique constraint (confirmed via findUnique usage in app)
  const existingWallet = await prisma.creditWallet.findFirst({
    where: { userId },
    select: { id: true },
  });
  if (!existingWallet) {
    await prisma.creditWallet.create({
      data: {
        userId,
        creditsMonthly: 1000,
        creditsUsed: 150,
        bonusCredits: 50,
        lastResetAt: startOfMonth,
        nextResetAt: startOfNextMonth,
      },
    });
  }
}

// ─── CV sessions ─────────────────────────────────────────────────────────────

async function seedCvSessions(
  prisma: any,
  userId: string,
  organizationId: string,
  career: Career,
): Promise<number> {
  const entries = [
    { daysBack: 0, score: 78 },
    { daysBack: 13, score: 72 },
    { daysBack: 27, score: 68 },
    { daysBack: 48, score: 63 },
  ];

  for (const { daysBack, score } of entries) {
    const createdAt = daysAgo(daysBack);
    const session = await prisma.cVAnalysisSession.create({
      data: {
        userId,
        organizationId,
        fileUrl: "https://example.com/resumes/mock-resume.pdf",
        fileName: `resume-${career.role.toLowerCase().replace(/\s+/g, "-")}.pdf`,
        fileSize: 48000,
        status: "completed",
        targetRole: career.role,
        targetFocus: career.cluster,
        createdAt,
        updatedAt: createdAt,
        completedAt: createdAt,
      },
      select: { id: true },
    });

    await prisma.cVAnalysisData.create({
      data: {
        sessionId: session.id,
        overallScore: score,
        progressStage: "complete",
        progressPercent: 100,
        // analysis_data.analysis.metadata is read by extractCvTargetContext in page.tsx
        analysisData: {
          analysis: {
            metadata: {
              target_focus: career.cluster,
              target_role: career.role,
            },
          },
        },
        createdAt,
        updatedAt: createdAt,
      },
    });
  }

  return entries.length;
}

// ─── Speech sessions ─────────────────────────────────────────────────────────

const SPEECH_TIMELINE = [
  { daysBack: 0, base: 82 },
  { daysBack: 2, base: 80 },
  { daysBack: 4, base: 78 },
  { daysBack: 9, base: 75 },
  { daysBack: 14, base: 72 },
  { daysBack: 21, base: 68 },
  { daysBack: 35, base: 64 },
  { daysBack: 52, base: 58 },
] as const;

async function seedSpeechSessions(
  prisma: any,
  userId: string,
  organizationId: string,
  career: Career,
  studentIndex: number,
): Promise<number> {
  const secondaryCareer =
    SECONDARY_CAREERS[(studentIndex + 1) % SECONDARY_CAREERS.length];

  for (let w = 0; w < SPEECH_TIMELINE.length; w++) {
    const slot = SPEECH_TIMELINE[w];
    const usePrimary = w % 3 !== 1;
    const slotCareer = usePrimary ? career : secondaryCareer;
    const createdAt = daysAgo(slot.daysBack);
    const base = slot.base;
    const j = (offset: number) =>
      Math.max(40, Math.min(95, base + offset));

    const scorecard = [
      { name: "Pace", score: j(2), rationale: "Pace held inside the ideal 120–150 wpm band for most of the run." },
      { name: "Clarity", score: j(4), rationale: "Articulation crisp; no swallowed consonants on key phrases." },
      { name: "Confidence", score: j(0), rationale: "Tone landed flat at sentence ends — no rising-pitch uncertainty." },
      { name: "Professionalism", score: j(-2), rationale: "Vocabulary matched the role; minor casual phrasing on transitions." },
      { name: "Consistency", score: j(1), rationale: "Energy steady across the recording; no drop-off in the back third." },
    ];

    const issues =
      base >= 75
        ? [
            {
              dimension: "Confidence",
              what_happened: "Two sentences trailed off with a downward whisper.",
              when: "00:42 and 01:18",
              why_it_matters: "Soft endings undercut otherwise strong points.",
              how_to_fix: "Land the final word of every key sentence at full volume.",
              drill: "Read three sentences and exaggerate the last word's emphasis.",
              severity: "low" as const,
            },
          ]
        : [
            {
              dimension: "Pace",
              what_happened: "Speech rate crept above 165 wpm during the technical section.",
              when: "01:05 – 01:45",
              why_it_matters: "Fast pace blurs technical precision for listeners.",
              how_to_fix: "Insert a half-beat pause after each key term.",
              drill: "Read a paragraph at 90 wpm, then re-read at 120 wpm.",
              severity: "medium" as const,
            },
            {
              dimension: "Clarity",
              what_happened: "Final consonants dropped on three multi-syllable words.",
              when: "Throughout",
              why_it_matters: "Listener has to mentally reconstruct the word.",
              how_to_fix: "Practice over-articulating word endings for 60 seconds before recording.",
              drill: "Tongue-twister warmup: 'unique New York' × 10.",
              severity: "high" as const,
            },
          ];

    const speechSession = await prisma.speechCoachSession.create({
      data: {
        userId,
        organizationId,
        cluster: slotCareer.cluster,
        jobRole: slotCareer.role,
        duration: 150 + (w * 12),
        started: true,
        createdAt,
        updatedAt: createdAt,
        endedAt: new Date(createdAt.getTime() + (3 + (w % 4)) * 60 * 1000),
      },
      select: { id: true },
    });

    await prisma.speechCoachAnalysisData.create({
      data: {
        sessionId: speechSession.id,
        progressStage: "complete",
        progressPercent: 100,
        analysisData: {
          result: {
            summary:
              base >= 75
                ? `Strong run — your ${slotCareer.role} delivery landed with confidence and clarity. One area to invest in next: stick the landing on closing sentences.`
                : `Solid attempt — your structure is coming together. The next lift comes from pace control and consistent articulation in the technical section.`,
            scorecard,
            issues,
            top_moments: [
              {
                start: 35,
                end: 52,
                note: "Confident opener with a specific outcome named.",
              },
            ],
            rewrites: [],
            drills: ["Read aloud 60s/day", "Record + re-record same intro"],
            targets: {
              pace_wpm: 135,
              filler_rate_per_min: 2,
              loudness_lufs: -16,
            },
          },
          analysisResult: {
            wpm: 128 + (w % 5) * 4,
            filler_bursts: [
              { start: 12.4, end: 12.7, type: "um" },
              { start: 47.1, end: 47.3, type: "like" },
            ],
            long_pauses: [{ start: 28.0, end: 30.5 }],
          },
        },
        createdAt,
        updatedAt: createdAt,
      },
    });
  }

  return SPEECH_TIMELINE.length;
}

// ─── Simulation sessions ─────────────────────────────────────────────────────

async function seedSimulationSessions(
  prisma: any,
  userId: string,
  organizationId: string,
  career: Career,
): Promise<number> {
  const entries = [
    { daysBack: 1, score: 82 },
    { daysBack: 20, score: 75 },
    { daysBack: 39, score: 68 },
  ];

  for (const { daysBack, score } of entries) {
    const createdAt = daysAgo(daysBack);

    const sim = await prisma.simulationSession.create({
      data: {
        userId,
        organizationId,
        cluster: career.cluster,
        role: career.role,
        name: `${career.role} Work Simulation`,
        description: `Simulated work scenario for a ${career.role} at a ${career.cluster} company.`,
        createdAt,
        updatedAt: createdAt,
      },
      select: { id: true },
    });

    await prisma.simulationGenerationJob.create({
      data: {
        sessionId: sim.id,
        userId,
        phase: "completed",
        status: "completed",
        state: {},
        references: {},
        createdAt,
        updatedAt: createdAt,
        completedAt: createdAt,
      },
    });

    const task = await prisma.simulationTask.create({
      data: {
        sessionId: sim.id,
        name: "Primary Task",
        description: `Handle a key work scenario as a ${career.role}.`,
        createdAt,
        updatedAt: createdAt,
      },
      select: { id: true },
    });

    const scene = await prisma.simulationScene.create({
      data: {
        taskId: task.id,
        type: "INTERACTION",
        title: "Work Scenario",
        description: `Respond to a realistic ${career.cluster} workplace situation.`,
        createdAt,
        updatedAt: createdAt,
      },
      select: { id: true },
    });

    await prisma.simulationSceneScore.create({
      data: {
        sceneId: scene.id,
        userId,
        score,
        maxScore: 100,
        status: "completed",
        breakdown: {
          decision: score,
          communication: score + 2,
          professionalism: score - 2,
        },
        createdAt,
        updatedAt: createdAt,
      },
    });
  }

  return entries.length;
}

// ─── Interview sessions ───────────────────────────────────────────────────────

const INTERVIEW_TIMELINE = [
  { daysBack: 0, kind: "scored", baseScore: 84 },
  { daysBack: 1, kind: "scored", baseScore: 81 },
  { daysBack: 3, kind: "scored", baseScore: 79 },
  { daysBack: 5, kind: "premature" },
  { daysBack: 7, kind: "scored", baseScore: 76 },
  { daysBack: 11, kind: "scored", baseScore: 74 },
  { daysBack: 14, kind: "scored", baseScore: 70 },
  { daysBack: 21, kind: "premature" },
  { daysBack: 28, kind: "scored", baseScore: 68 },
  { daysBack: 35, kind: "scored", baseScore: 64 },
  { daysBack: 42, kind: "scored", baseScore: 60 },
  { daysBack: -1, kind: "in-progress" },
] as const;

const SECONDARY_CAREERS: Career[] = [
  { cluster: "Marketing", role: "Brand Strategist" },
  { cluster: "Education", role: "Instructional Coach" },
  { cluster: "Operations", role: "Operations Manager" },
  { cluster: "Design", role: "Product Designer" },
];

const SAMPLE_QUESTIONS = [
  "Tell me about a time you had to defend a recommendation to a senior stakeholder.",
  "Walk me through how you'd approach an ambiguous problem with limited data.",
  "Describe a project you led end-to-end and the outcome it drove.",
  "How do you decide what to prioritize when everything feels urgent?",
  "Give me an example of a conflict with a coworker and how you resolved it.",
] as const;

async function seedInterviewSessions(
  prisma: any,
  userId: string,
  organizationId: string,
  career: Career,
  studentIndex: number,
): Promise<number> {
  const secondaryCareer = SECONDARY_CAREERS[studentIndex % SECONDARY_CAREERS.length];

  for (let w = 0; w < INTERVIEW_TIMELINE.length; w++) {
    const slot = INTERVIEW_TIMELINE[w];
    const usePrimary = w % 3 !== 1;
    const slotCareer = usePrimary ? career : secondaryCareer;
    const createdAt =
      slot.daysBack < 0
        ? new Date(Date.now() + 5 * 60 * 1000)
        : daysAgo(slot.daysBack);
    const interviewType =
      INTERVIEW_TYPES[(studentIndex + w) % INTERVIEW_TYPES.length];

    if (slot.kind === "in-progress") {
      await prisma.interviewSession.create({
        data: {
          userId,
          organizationId,
          status: "active",
          metadata: {
            cluster: slotCareer.cluster,
            job_role: slotCareer.role,
            interviewType,
            dynamicVariables: {
              cluster: slotCareer.cluster,
              job_role: slotCareer.role,
            },
          },
          startedAt: createdAt,
          createdAt,
          updatedAt: createdAt,
        },
      });
      continue;
    }

    const endedAt = new Date(
      createdAt.getTime() + (8 + (w % 6)) * 60 * 1000,
    );

    const session = await prisma.interviewSession.create({
      data: {
        userId,
        organizationId,
        status: "completed",
        metadata: {
          cluster: slotCareer.cluster,
          job_role: slotCareer.role,
          interviewType,
          dynamicVariables: {
            cluster: slotCareer.cluster,
            job_role: slotCareer.role,
          },
        },
        startedAt: createdAt,
        endedAt,
        createdAt,
        updatedAt: createdAt,
      },
      select: { id: true },
    });

    if (slot.kind === "premature") {
      await prisma.interviewTranscript.create({
        data: {
          sessionId: session.id,
          role: "ai",
          text: `Welcome to your ${slotCareer.role} interview. Let's start broadly — could you tell me a bit about yourself?`,
          turn: 0,
          createdAt,
        },
      });
      continue;
    }

    const rawScore = slot.baseScore;
    const jitter = (offset: number) =>
      Math.max(40, Math.min(95, rawScore + offset));

    await prisma.interviewSessionScore.create({
      data: {
        sessionId: session.id,
        question: SAMPLE_QUESTIONS[w % SAMPLE_QUESTIONS.length],
        answer: `In my most recent role I led a ${slotCareer.cluster.toLowerCase()} initiative where we shipped a ${slotCareer.role.toLowerCase()} change that moved a key metric.`,
        communicationClarityScore: jitter(2),
        contentScore: jitter(4),
        technicalDepthScore: jitter(-3),
        behavioralStructureScore: jitter(1),
        confidenceScore: jitter(0),
        relevanceScore: jitter(3),
        seniorityScore: jitter(-2),
        concisenessScore: jitter(-1),
        contentComments:
          "Solid framing; you anchored on a specific outcome and named the metric.",
        behavioralStructureComments:
          "Situation and Action were clear — close with the Result more explicitly.",
        confidenceComments:
          "Steady tone throughout, no rising-pitch ending.",
        createdAt,
      },
    });

    await prisma.interviewTranscript.createMany({
      data: [
        {
          sessionId: session.id,
          role: "ai",
          text: SAMPLE_QUESTIONS[w % SAMPLE_QUESTIONS.length],
          turn: 0,
          createdAt,
        },
        {
          sessionId: session.id,
          role: "user",
          text: `So in Q${(w % 4) + 1} I noticed a ${slotCareer.cluster.toLowerCase()} variance that turned out to matter — I traced it back to a misclassified line item, flagged it with finance, and got it reallocated before close.`,
          turn: 1,
          createdAt: new Date(createdAt.getTime() + 30 * 1000),
        },
        {
          sessionId: session.id,
          role: "ai",
          text: "Great — what was the measurable outcome?",
          turn: 2,
          createdAt: new Date(createdAt.getTime() + 60 * 1000),
        },
        {
          sessionId: session.id,
          role: "user",
          text:
            "We saved about 18% on the quarterly forecast and surfaced a control gap that prevented two more misclassifications the following month.",
          turn: 3,
          createdAt: new Date(createdAt.getTime() + 90 * 1000),
        },
      ],
    });
  }

  return INTERVIEW_TIMELINE.length;
}
