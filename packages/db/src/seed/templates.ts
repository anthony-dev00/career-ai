/**
 * Phase 1: Seed template structure (template → units → weeks).
 * Walks data/curriculum/templates/{family}/{D}-days.json and upserts
 * CurriculumTemplate (with familySlug + daysPerWeek), CurriculumUnit, CurriculumWeek.
 */
import fs from "node:fs";
import path from "node:path";

interface TemplateJson {
  curriculum: {
    name: string;
    slug: string;
    description: string;
    modelType: string;
    totalWeeks: number;
    familySlug?: string;
    daysPerWeek?: number;
    iddMode?: boolean;
  };
  units: Array<{
    name: string;
    description: string;
    order: number;
    toolType: string;
    teksCode: string;
    teksDescription: string;
    weeks: Array<{
      weekNumber: number;
      title: string;
      description: string;
      lessons: unknown[];
    }>;
  }>;
}

export async function seedTemplates(
  prisma: any,
  templatesDir: string,
  opts: { force: boolean; dryRun: boolean; familyFilter?: string },
): Promise<{ created: number; skipped: number }> {
  let created = 0;
  let skipped = 0;

  if (!fs.existsSync(templatesDir)) {
    console.log("  [templates] No templates directory found");
    return { created, skipped };
  }

  // Walk family subdirectories: templates/{family}/{D}-days.json
  const familyDirs = fs
    .readdirSync(templatesDir, { withFileTypes: true })
    .filter((d) => d.isDirectory());

  for (const familyDir of familyDirs) {
    if (opts.familyFilter && familyDir.name !== opts.familyFilter) continue;

    const familyPath = path.join(templatesDir, familyDir.name);
    const cadenceFiles = fs
      .readdirSync(familyPath)
      .filter((f) => f.endsWith(".json"));

    for (const file of cadenceFiles) {
      const raw = JSON.parse(
        fs.readFileSync(path.join(familyPath, file), "utf-8"),
      ) as TemplateJson;
      const { curriculum, units } = raw;

      // Check if already exists (by composite unique: familySlug + daysPerWeek + iddMode)
      const checkFamily = curriculum.familySlug ?? familyDir.name;
      const checkDays = curriculum.daysPerWeek ?? 2;
      const checkIdd = curriculum.iddMode ?? false;
      const existing = await prisma.curriculumTemplate.findUnique({
        where: {
          familySlug_daysPerWeek_iddMode: {
            familySlug: checkFamily,
            daysPerWeek: checkDays,
            iddMode: checkIdd,
          },
        },
        select: { id: true, slug: true },
      });

      if (existing && !opts.force) {
        console.log(`  [templates] ✓ "${curriculum.name}" (${checkFamily}/${checkDays}d) already exists as ${existing.slug}`);
        skipped++;
        continue;
      }

      if (opts.dryRun) {
        const weekCount = units.reduce(
          (s: number, u: any) => s + u.weeks.length,
          0,
        );
        console.log(
          `  [templates] Would seed: "${curriculum.name}" (${units.length} units, ${weekCount} weeks)`,
        );
        skipped++;
        continue;
      }

      // Upsert template by composite unique (familySlug, daysPerWeek, iddMode)
      // This handles V1→V2 migration: old records like "36-week-teks-career-readiness-starter"
      // get updated with the new slug "36-weeks-2-days" when they share the same family+cadence slot.
      const resolvedFamily = curriculum.familySlug ?? familyDir.name;
      const resolvedDays = curriculum.daysPerWeek ?? 2;
      const resolvedIdd = curriculum.iddMode ?? false;

      const template = await prisma.curriculumTemplate.upsert({
        where: {
          familySlug_daysPerWeek_iddMode: {
            familySlug: resolvedFamily,
            daysPerWeek: resolvedDays,
            iddMode: resolvedIdd,
          },
        },
        create: {
          name: curriculum.name,
          slug: curriculum.slug,
          description: curriculum.description,
          modelType: curriculum.modelType,
          totalWeeks: curriculum.totalWeeks,
          familySlug: resolvedFamily,
          daysPerWeek: resolvedDays,
          iddMode: resolvedIdd,
          isPublished: true,
        },
        update: {
          name: curriculum.name,
          slug: curriculum.slug,
          description: curriculum.description,
          modelType: curriculum.modelType,
          totalWeeks: curriculum.totalWeeks,
          iddMode: resolvedIdd,
          isPublished: true,
        },
      });

      // Seed units and weeks
      for (const unit of units) {
        const dbUnit = await prisma.curriculumUnit.upsert({
          where: {
            templateId_order: {
              templateId: template.id,
              order: unit.order,
            },
          },
          create: {
            templateId: template.id,
            name: unit.name,
            description: unit.description,
            order: unit.order,
            toolType: unit.toolType,
            teksCode: unit.teksCode,
            teksDescription: unit.teksDescription,
          },
          update: opts.force
            ? {
                name: unit.name,
                description: unit.description,
                toolType: unit.toolType,
                teksCode: unit.teksCode,
                teksDescription: unit.teksDescription,
              }
            : {},
        });

        for (const week of unit.weeks) {
          await prisma.curriculumWeek.upsert({
            where: {
              unitId_weekNumber: {
                unitId: dbUnit.id,
                weekNumber: week.weekNumber,
              },
            },
            create: {
              unitId: dbUnit.id,
              weekNumber: week.weekNumber,
              title: week.title,
              description: week.description,
              order: week.weekNumber,
            },
            update: opts.force
              ? { title: week.title, description: week.description }
              : {},
          });
        }
      }

      const weekCount = units.reduce(
        (s: number, u: any) => s + u.weeks.length,
        0,
      );
      console.log(
        `  [templates] ✓ Seeded "${curriculum.name}" (${units.length} units, ${weekCount} weeks)`,
      );
      created++;
    }
  }

  return { created, skipped };
}
