/**
 * Phase 3: Seed quizzes and tests from generated artifacts.
 * Walks data/curriculum/generated/{family}/grade-{G}/{D}-days[-idd]/v{N}/quizzes/v{P}/*.json
 * and .../tests/v{P}/*.json, creating CurriculumQuiz/CurriculumTest + CurriculumQuestion records.
 * Supports legacy flat structure (files directly in quizzes/ or tests/).
 */
import fs from "node:fs";
import path from "node:path";

interface QuizArtifact {
  metadata: {
    templateSlug: string;
    grade: number;
    version: number;
    unitOrder: number;
    weekNumber: number;
    type: "quiz" | "test";
    title: string;
  };
  questions: Array<{
    questionText: string;
    options: Array<{ text: string; correct: boolean }>;
    explanation: string;
    teksCode: string;
  }>;
}

export async function seedAssessments(
  prisma: any,
  generatedDir: string,
  opts: {
    force: boolean;
    dryRun: boolean;
    familyFilter?: string;
    gradeFilter?: number;
  },
): Promise<{ inserted: number; skipped: number; errors: number }> {
  let inserted = 0;
  let skipped = 0;
  let errors = 0;

  if (!fs.existsSync(generatedDir)) {
    console.log("  [assessments] No generated directory found");
    return { inserted, skipped, errors };
  }

  // Walk: generated/{family}/grade-{G}/{D}-days[-idd]/v{N}/quizzes/ and .../tests/
  const familyDirs = fs
    .readdirSync(generatedDir, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .filter((d) => !opts.familyFilter || d.name === opts.familyFilter);

  for (const familyDir of familyDirs) {
    const familyPath = path.join(generatedDir, familyDir.name);
    const gradeDirs = fs
      .readdirSync(familyPath, { withFileTypes: true })
      .filter((d) => d.isDirectory() && /^grade-\d+$/.test(d.name))
      .filter((d) => {
        if (!opts.gradeFilter) return true;
        return (
          parseInt(d.name.replace("grade-", ""), 10) === opts.gradeFilter
        );
      });

    for (const gradeDir of gradeDirs) {
      const gradePath = path.join(familyPath, gradeDir.name);

      const cadenceDirs = fs
        .readdirSync(gradePath, { withFileTypes: true })
        .filter((d) => d.isDirectory() && /^\d+-days/.test(d.name));

      for (const cadenceDir of cadenceDirs) {
        const cadencePath = path.join(gradePath, cadenceDir.name);

        // Only seed latest version (newest v{N})
        // Support two directory layouts:
        //   Layout A: cadencePath/v{N}/quizzes/  (version at cadence level)
        //   Layout B: cadencePath/quizzes/v{N}/  (version inside quiz/test dir)
        const versionDirs = fs
          .readdirSync(cadencePath, { withFileTypes: true })
          .filter((d) => d.isDirectory() && /^v\d+$/.test(d.name))
          .sort((a, b) => {
            const av = parseInt(a.name.slice(1), 10);
            const bv = parseInt(b.name.slice(1), 10);
            return bv - av;
          });

        let versionPath: string;

        if (versionDirs.length > 0) {
          // Layout A: version dir at cadence level
          versionPath = path.join(cadencePath, versionDirs[0].name);
        } else {
          // Layout B: no version dir at cadence level, use cadence dir directly
          // (versioned subdirs will be discovered inside quizzes/ and tests/)
          versionPath = cadencePath;
        }

        for (const subDir of ["quizzes", "tests"] as const) {
          const assessmentDir = path.join(versionPath, subDir);
          if (!fs.existsSync(assessmentDir)) continue;

          // Walk versioned subdirectories: quizzes/v1/, quizzes/v2/, etc.
          const entries = fs.readdirSync(assessmentDir, { withFileTypes: true });
          const quizVersionSubDirs = entries
            .filter((e) => e.isDirectory() && /^v\d+$/.test(e.name))
            .map((e) => ({
              quizVersion: parseInt(e.name.slice(1), 10),
              dirPath: path.join(assessmentDir, e.name),
            }))
            .sort((a, b) => a.quizVersion - b.quizVersion);

          // Legacy: flat JSON files directly in quizzes/ or tests/
          const legacyFiles = entries
            .filter((e) => e.isFile() && e.name.endsWith(".json"))
            .map((e) => e.name);

          const batches: Array<{
            quizVersion: number;
            files: string[];
            dir: string;
          }> = [];

          if (legacyFiles.length > 0) {
            batches.push({ quizVersion: 1, files: legacyFiles, dir: assessmentDir });
          }

          for (const vs of quizVersionSubDirs) {
            const files = fs
              .readdirSync(vs.dirPath)
              .filter((f) => f.endsWith(".json"));
            if (files.length > 0) {
              batches.push({ quizVersion: vs.quizVersion, files, dir: vs.dirPath });
            }
          }

          if (batches.length === 0) continue;

          for (const batch of batches) {
            if (opts.dryRun) {
              console.log(
                `  [assessments] Would seed: ${familyDir.name} ${gradeDir.name} ${cadenceDir.name} ${subDir}/v${batch.quizVersion} (${batch.files.length} files)`,
              );
              skipped += batch.files.length;
              continue;
            }

            console.log(
              `  [assessments] → Seeding ${batch.files.length} ${subDir} v${batch.quizVersion} from ${familyDir.name} ${gradeDir.name} ${cadenceDir.name}`,
            );

            for (const file of batch.files) {
              const raw = fs.readFileSync(
                path.join(batch.dir, file),
                "utf-8",
              );
              const artifact = JSON.parse(raw) as QuizArtifact;
              const { metadata, questions } = artifact;
              // Override quizVersion from directory structure
              (metadata as any).quizVersion = batch.quizVersion;
              const label = `U${metadata.unitOrder}W${metadata.weekNumber} v${batch.quizVersion}`;

              try {
                const week = await prisma.curriculumWeek.findFirst({
                  where: {
                    unit: {
                      template: { slug: metadata.templateSlug },
                      order: metadata.unitOrder,
                    },
                    weekNumber: metadata.weekNumber,
                  },
                });

                if (!week) {
                  errors++;
                  console.warn(
                    `  [assessments] ✗ ${file}: Parent week not found. Was Phase 1 run?`,
                  );
                  continue;
                }

                if (metadata.type === "quiz") {
                  const grade = parseInt(gradeDir.name.replace("grade-", ""), 10);
                  const result = await seedQuiz(
                    prisma,
                    opts,
                    week.id,
                    grade,
                    metadata,
                    questions,
                  );
                  inserted += result.inserted;
                  skipped += result.skipped;
                } else {
                  const grade = parseInt(gradeDir.name.replace("grade-", ""), 10);
                  const result = await seedTest(
                    prisma,
                    opts,
                    week.id,
                    grade,
                    metadata,
                    questions,
                  );
                  inserted += result.inserted;
                  skipped += result.skipped;
                }
              } catch (err) {
                errors++;
                console.error(
                  `  [assessments] ✗ ${label}: ${err instanceof Error ? err.message : err}`,
                );
              }
            }
          }
        }
      }
    }
  }

  return { inserted, skipped, errors };
}

// ─── Quiz seeder ────────────────────────────────────────────────

async function seedQuiz(
  prisma: any,
  opts: { force: boolean },
  weekId: string,
  grade: number,
  metadata: QuizArtifact["metadata"],
  questions: QuizArtifact["questions"],
): Promise<{ inserted: number; skipped: number }> {
  const quizVersion = (metadata as any).quizVersion ?? 1;
  const label = `U${metadata.unitOrder}W${metadata.weekNumber} G${grade} v${quizVersion}`;

  const existing = await prisma.curriculumQuiz.findUnique({
    where: { weekId_version_grade: { weekId, version: quizVersion, grade } },
    select: { id: true },
  });

  if (existing && !opts.force) {
    console.log(`  [assessments] ✓ quiz ${label} already exists`);
    return { inserted: 0, skipped: 1 };
  }

  let quizId: string;

  if (existing && opts.force) {
    await prisma.curriculumQuestion.deleteMany({ where: { quizId: existing.id } });
    await prisma.curriculumQuiz.update({
      where: { id: existing.id },
      data: { title: metadata.title },
    });
    quizId = existing.id;
    console.log(`  [assessments] ↻ updated quiz ${label} "${metadata.title}"`);
  } else {
    // Unset previous default for this week+grade so the newest version becomes active
    await prisma.curriculumQuiz.updateMany({
      where: { weekId, grade, isDefault: true },
      data: { isDefault: false },
    });
    const quiz = await prisma.curriculumQuiz.create({
      data: {
        weekId,
        grade,
        title: metadata.title,
        version: quizVersion,
        isDefault: true,
      },
    });
    quizId = quiz.id;
    console.log(
      `  [assessments] ✓ created quiz ${label} "${metadata.title}" (${questions.length} questions)`,
    );
  }

  for (let i = 0; i < questions.length; i++) {
    await prisma.curriculumQuestion.create({
      data: {
        quizId,
        questionText: questions[i].questionText,
        options: questions[i].options,
        explanation: questions[i].explanation,
        order: i + 1,
        teksCode: questions[i].teksCode,
      },
    });
  }

  return { inserted: 1, skipped: 0 };
}

// ─── Test seeder ────────────────────────────────────────────────

async function seedTest(
  prisma: any,
  opts: { force: boolean },
  weekId: string,
  grade: number,
  metadata: QuizArtifact["metadata"],
  questions: QuizArtifact["questions"],
): Promise<{ inserted: number; skipped: number }> {
  const testVersion = (metadata as any).quizVersion ?? 1;
  const label = `U${metadata.unitOrder}W${metadata.weekNumber} G${grade} v${testVersion}`;

  const existing = await prisma.curriculumTest.findUnique({
    where: { weekId_version_grade: { weekId, version: testVersion, grade } },
    select: { id: true },
  });

  if (existing && !opts.force) {
    console.log(`  [assessments] ✓ test ${label} already exists`);
    return { inserted: 0, skipped: 1 };
  }

  let testId: string;

  if (existing && opts.force) {
    await prisma.curriculumQuestion.deleteMany({ where: { testId: existing.id } });
    await prisma.curriculumTest.update({
      where: { id: existing.id },
      data: { title: metadata.title, questionCount: questions.length },
    });
    testId = existing.id;
    console.log(`  [assessments] ↻ updated test ${label} "${metadata.title}"`);
  } else {
    // Unset previous default for this week+grade so the newest version becomes active
    await prisma.curriculumTest.updateMany({
      where: { weekId, grade, isDefault: true },
      data: { isDefault: false },
    });
    const test = await prisma.curriculumTest.create({
      data: {
        weekId,
        grade,
        title: metadata.title,
        version: testVersion,
        isDefault: true,
        questionCount: questions.length,
      },
    });
    testId = test.id;
    console.log(
      `  [assessments] ✓ created test ${label} "${metadata.title}" (${questions.length} questions)`,
    );
  }

  for (let i = 0; i < questions.length; i++) {
    await prisma.curriculumQuestion.create({
      data: {
        testId,
        questionText: questions[i].questionText,
        options: questions[i].options,
        explanation: questions[i].explanation,
        order: i + 1,
        teksCode: questions[i].teksCode,
      },
    });
  }

  return { inserted: 1, skipped: 0 };
}
