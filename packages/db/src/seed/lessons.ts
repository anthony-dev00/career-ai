/**
 * Phase 2: Seed lesson content from generated artifacts.
 * Walks generated lesson artifacts and inserts CurriculumLesson records linked
 * to the existing week hierarchy. Lesson Plate content lives in
 * CurriculumDoc, not on the CurriculumLesson row.
 *
 * Supported layouts:
 *   - current flat layout: generated/{family}/grade-{G}/{D}-days[-idd]/*.json
 *   - legacy layout:       generated/{family}/grade-{G}/{D}-days[-idd]/v{N}/*.json
 *
 * Insert-only by default; use --force for upsert mode.
 */
import fs from "node:fs";
import path from "node:path";

import {
  appendPlateUpdate,
  createDocWithInitialPlate,
} from "../curriculum/doc-service.js";

interface LessonArtifact {
  metadata: {
    templateSlug: string;
    grade: number;
    version: number;
    unit: number;
    week: number;
    lesson: number;
    title: string;
    objective: string;
    teksCode: string;
    teksObjective: string;
    vocabulary: string[];
    reflectionPrompt: string;
    toolType: string;
    durationMinutes: number;
    familySlug?: string;
    daysPerWeek?: number;
    iddMode?: boolean;
  };
  instructionContent: unknown[];
  rawMarkdown?: string;
}

export async function seedLessons(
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
    console.log("  [lessons] No generated directory found");
    return { inserted, skipped, errors };
  }

  // Walk: generated/{family}/grade-{G}/{D}-days[-idd]/(flat or legacy v{N}/)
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
      const grade = parseInt(gradeDir.name.replace("grade-", ""), 10);
      const gradePath = path.join(familyPath, gradeDir.name);

      // Find cadence directories (e.g., 2-days, 3-days-idd)
      const cadenceDirs = fs
        .readdirSync(gradePath, { withFileTypes: true })
        .filter((d) => d.isDirectory() && /^\d+-days/.test(d.name));

      for (const cadenceDir of cadenceDirs) {
        const cadencePath = path.join(gradePath, cadenceDir.name);

        // Legacy layout: version directories sorted newest first.
        const versionDirs = fs
          .readdirSync(cadencePath, { withFileTypes: true })
          .filter((d) => d.isDirectory() && /^v\d+$/.test(d.name))
          .sort((a, b) => {
            const av = parseInt(a.name.slice(1), 10);
            const bv = parseInt(b.name.slice(1), 10);
            return bv - av;
          });

        const latestVersion = versionDirs[0];
        const versionPath = latestVersion
          ? path.join(cadencePath, latestVersion.name)
          : cadencePath;

        const lessonFiles = fs
          .readdirSync(versionPath, { withFileTypes: true })
          .filter((entry) => entry.isFile() && entry.name.endsWith(".json"))
          .map((entry) => entry.name)
          .filter((name) => !name.startsWith("."));

        if (lessonFiles.length === 0) continue;

        const firstArtifactRaw = fs.readFileSync(
          path.join(versionPath, lessonFiles[0]!),
          "utf-8",
        );
        const firstArtifact = JSON.parse(firstArtifactRaw) as LessonArtifact;
        const lessonVersion =
          latestVersion
            ? parseInt(latestVersion.name.slice(1), 10)
            : firstArtifact.metadata.version;

        // Derive template slug from family + cadence directory name.
        // IDD templates include the suffix in their slug (e.g. "36-weeks-3-days-idd"),
        // so we must NOT strip it — otherwise the count check queries the wrong template.
        const slug = `${familyDir.name}-${cadenceDir.name}`;

        // Surface check: COUNT vs file count
        const dbCount = await prisma.curriculumLesson.count({
          where: {
            grade,
            version: lessonVersion,
            archivedAt: null,
            week: { unit: { template: { slug } } },
          },
        });

        if (!opts.force && dbCount >= lessonFiles.length) {
          console.log(
            `  [lessons] ✓ ${familyDir.name} grade-${grade} ${cadenceDir.name}: already seeded (${dbCount} records)`,
          );
          skipped += lessonFiles.length;
          continue;
        }

        if (opts.dryRun) {
          console.log(
            `  [lessons] Would seed: ${familyDir.name} grade-${grade} ${cadenceDir.name} ${latestVersion.name} (${lessonFiles.length} lessons)`,
          );
          skipped += lessonFiles.length;
          continue;
        }

        console.log(
          `  [lessons] → Seeding ${familyDir.name} grade-${grade} ${cadenceDir.name} ${
            latestVersion?.name ?? "flat"
          }: ${lessonFiles.length} lessons`,
        );

        for (const file of lessonFiles) {
          try {
            const raw = fs.readFileSync(path.join(versionPath, file), "utf-8");
            const artifact = JSON.parse(raw) as LessonArtifact;
            const { metadata, instructionContent } = artifact;

            const week = await prisma.curriculumWeek.findFirst({
              where: {
                unit: {
                  template: { slug: metadata.templateSlug },
                  order: metadata.unit,
                },
                weekNumber: metadata.week,
              },
            });

            if (!week) {
              skipped++;
              console.warn(
                `  [lessons] ✗ ${file}: Parent week not found (U${metadata.unit}W${metadata.week}). Was Phase 1 run?`,
              );
              continue;
            }

            if (opts.force) {
              const lessonRow = await prisma.curriculumLesson.upsert({
                where: {
                  weekId_order_grade_version: {
                    weekId: week.id,
                    order: metadata.lesson,
                    grade: metadata.grade,
                    version: metadata.version,
                  },
                },
                create: {
                  weekId: week.id,
                  title: metadata.title,
                  objective: metadata.objective,
                  order: metadata.lesson,
                  grade: metadata.grade,
                  version: metadata.version,
                  reflectionPrompt: metadata.reflectionPrompt,
                  durationMinutes: metadata.durationMinutes,
                  vocabulary: metadata.vocabulary,
                  teksCode: metadata.teksCode,
                  teksObjective: metadata.teksObjective,
                },
                update: {
                  archivedAt: null,
                  title: metadata.title,
                  objective: metadata.objective,
                  reflectionPrompt: metadata.reflectionPrompt,
                  vocabulary: metadata.vocabulary,
                  teksCode: metadata.teksCode,
                  teksObjective: metadata.teksObjective,
                },
                select: { id: true, docId: true },
              });

              if (!lessonRow.docId) {
                const doc = await createDocWithInitialPlate({
                  scope: "MASTER",
                  targetType: "lesson",
                  targetId: lessonRow.id,
                  authorId: "system",
                  plate: instructionContent as unknown[],
                });
                await prisma.curriculumLesson.update({
                  where: { id: lessonRow.id },
                  data: { docId: doc.id },
                });
              } else {
                await appendPlateUpdate({
                  docId: lessonRow.docId,
                  plate: instructionContent as unknown[],
                  kind: "SYSTEM",
                  authorId: "system",
                  summary: "seed lesson artifact",
                });
              }
            } else {
              const existing = await prisma.curriculumLesson.findUnique({
                where: {
                  weekId_order_grade_version: {
                    weekId: week.id,
                    order: metadata.lesson,
                    grade: metadata.grade,
                    version: metadata.version,
                  },
                },
                select: { id: true, docId: true },
              });

              if (existing) {
                skipped++;
                continue;
              }

              const lessonRow = await prisma.curriculumLesson.create({
                data: {
                  weekId: week.id,
                  title: metadata.title,
                  objective: metadata.objective,
                  order: metadata.lesson,
                  grade: metadata.grade,
                  version: metadata.version,
                  reflectionPrompt: metadata.reflectionPrompt,
                  durationMinutes: metadata.durationMinutes,
                  vocabulary: metadata.vocabulary,
                  teksCode: metadata.teksCode,
                  teksObjective: metadata.teksObjective,
                },
                select: { id: true },
              });

              const doc = await createDocWithInitialPlate({
                scope: "MASTER",
                targetType: "lesson",
                targetId: lessonRow.id,
                authorId: "system",
                plate: instructionContent as unknown[],
              });
              await prisma.curriculumLesson.update({
                where: { id: lessonRow.id },
                data: { docId: doc.id },
              });
            }

            inserted++;
          } catch (err) {
            errors++;
            console.error(
              `  [lessons] ✗ ${file}: ${err instanceof Error ? err.message : err}`,
            );
          }
        }
      }
    }
  }

  return { inserted, skipped, errors };
}
