/**
 * Phase 4: Seed career exploration data from JSON.
 *
 * Reads career records from data/careers/seed-data.json and upserts
 * them into the career_data table via Prisma.
 *
 * Each career is identified by its unique onetCode for upsert operations.
 */
import fs from "node:fs";
import path from "node:path";
import { Prisma, type PrismaClient } from "../generated/client.js";

// ─── Types ─────────────────────────────────────────────────────

interface CareerSeedRecord {
  onetCode: string | null;
  blsCode: string | null;
  title: string;
  description: string;
  cluster: string;
  medianSalary: number | null;
  salaryRange: {
    low: number;
    high: number;
    entry: number;
  } | null;
  growthOutlook: string | null;
  growthPercent: number | null;
  educationTypical: string | null;
  educationRequirements: {
    minimum: string;
    recommended: string;
    helpful: string;
  } | null;
  keySkills: string[];
  dayInTheLife: string | null;
  texasSpecific: {
    majorEmployers: string[];
    hotCities: string[];
    notes: string;
    salaryAdjustment: number;
  } | null;
}

interface SeedOptions {
  force: boolean;
  dryRun: boolean;
}

interface SeedResult {
  created: number;
  updated: number;
  skipped: number;
  errors: number;
}

function toNullableJsonInput(
  value: CareerSeedRecord["salaryRange"] | CareerSeedRecord["educationRequirements"] | CareerSeedRecord["texasSpecific"],
): Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput {
  return value === null ? Prisma.JsonNull : value;
}

// ─── Seeder ────────────────────────────────────────────────────

export async function seedCareers(
  prisma: PrismaClient,
  dataDir: string,
  opts: SeedOptions,
): Promise<SeedResult> {
  const seedFile = path.join(dataDir, "seed-data.json");

  if (!fs.existsSync(seedFile)) {
    console.log("  [careers] No seed data found at", seedFile, "— skipping");
    return { created: 0, updated: 0, skipped: 0, errors: 0 };
  }

  let careers: CareerSeedRecord[];
  try {
    const raw = fs.readFileSync(seedFile, "utf-8");
    careers = JSON.parse(raw);
  } catch (error) {
    console.error(`  [careers] Failed to read or parse seed data from ${seedFile}:`, error);
    return { created: 0, updated: 0, skipped: 0, errors: 1 };
  }

  console.log(`  [careers] Found ${careers.length} career records`);

  let created = 0;
  let updated = 0;
  let skipped = 0;
  let errors = 0;

  for (const career of careers) {
    try {
      // Skip records without an onetCode — they can't be upserted
      if (!career.onetCode) {
        console.log(`  [careers] Skipping "${career.title}" — no onetCode`);
        skipped++;
        continue;
      }

      if (opts.dryRun) {
        const action = opts.force ? "Would upsert" : "Would create";
        console.log(`  [careers] ${action}: ${career.title} (${career.onetCode})`);
        skipped++;
        continue;
      }

      if (opts.force) {
        const existing = await prisma.careerData.findUnique({
          where: { onetCode: career.onetCode },
          select: { onetCode: true },
        });

        await prisma.careerData.upsert({
          where: { onetCode: career.onetCode },
          update: {
            blsCode: career.blsCode,
            title: career.title,
            description: career.description,
            cluster: career.cluster,
            medianSalary: career.medianSalary,
            salaryRange: toNullableJsonInput(career.salaryRange),
            growthOutlook: career.growthOutlook,
            growthPercent: career.growthPercent,
            educationTypical: career.educationTypical,
            educationRequirements: toNullableJsonInput(career.educationRequirements),
            keySkills: career.keySkills,
            dayInTheLife: career.dayInTheLife,
            texasSpecific: toNullableJsonInput(career.texasSpecific),
          },
          create: {
            onetCode: career.onetCode,
            blsCode: career.blsCode,
            title: career.title,
            description: career.description,
            cluster: career.cluster,
            medianSalary: career.medianSalary,
            salaryRange: toNullableJsonInput(career.salaryRange),
            growthOutlook: career.growthOutlook,
            growthPercent: career.growthPercent,
            educationTypical: career.educationTypical,
            educationRequirements: toNullableJsonInput(career.educationRequirements),
            keySkills: career.keySkills,
            dayInTheLife: career.dayInTheLife,
            texasSpecific: toNullableJsonInput(career.texasSpecific),
          },
        });

        if (existing) {
          updated++;
        } else {
          created++;
        }
      } else {
        // Check if record exists
        const existing = await prisma.careerData.findUnique({
          where: { onetCode: career.onetCode },
          select: { onetCode: true },
        });

        if (existing) {
          console.log(
            `  [careers] Skipping "${career.title}" — already exists`,
          );
          skipped++;
          continue;
        }

        await prisma.careerData.create({
          data: {
            onetCode: career.onetCode,
            blsCode: career.blsCode,
            title: career.title,
            description: career.description,
            cluster: career.cluster,
            medianSalary: career.medianSalary,
            salaryRange: career.salaryRange ?? undefined,
            growthOutlook: career.growthOutlook,
            growthPercent: career.growthPercent,
            educationTypical: career.educationTypical,
            educationRequirements: career.educationRequirements ?? undefined,
            keySkills: career.keySkills,
            dayInTheLife: career.dayInTheLife,
            texasSpecific: career.texasSpecific ?? undefined,
          },
        });

        created++;
      }
    } catch (err) {
      console.error(`  [careers] Error seeding "${career.title}":`, err);
      errors++;
    }
  }

  return { created, updated, skipped, errors };
}
