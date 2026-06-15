/**
 * Main seed entry point.
 *
 * Runs all seeders in dependency order:
 *   Phase 0: TEKS Standards (from TEA Simplified CSVs)
 *   Phase 1: Templates (template → units → weeks)
 *   Phase 2: Lessons (generated content into weeks)
 *   Phase 3: Assessments (quizzes + tests with questions)
 *   Phase 4: Careers (career profile entries)
 *   Phase 4b: Ready-made work simulations (product content, all envs)
 *   Phase 5: Dev Users & Classes (NODE_ENV=development only)
 *   Phase 6: SSO Configuration  (NODE_ENV=development + provider creds in env)
 *
 * Add new seed modules by creating a file in ./seed/ and calling it from here.
 *
 * Usage:
 *   prisma db seed                                   # seed all (Postgres only)
 *   prisma db seed -- --pinecone                     # also seed TEKS to Pinecone
 *   prisma db seed -- --template <slug> --grade 10   # filter
 *   prisma db seed -- --dry-run                      # preview
 *   prisma db seed -- --force                        # upsert mode
 *
 * Requires NODE_ENV to be set (add NODE_ENV=development to your .env file).
 */
import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { seedTeks } from "./seed/teks.js";
import { seedTemplates } from "./seed/templates.js";
import { seedLessons } from "./seed/lessons.js";
import { seedAssessments } from "./seed/assessments.js";
import { seedCareers } from "./seed/careers.js";
import { seedUsers } from "./seed/users.js";
import { seedSso } from "./seed/sso.js";
import { seedWorkSimulations } from "./seed/work-simulations.js";
import { seedStudentDashboard } from "./seed/student-dashboard.js";

// ─── Paths ──────────────────────────────────────────────────────

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// packages/db/src/ → monorepo root is ../../..
const MONOREPO_ROOT = path.resolve(__dirname, "../../..");
const DATA_DIR = path.resolve(MONOREPO_ROOT, "data/curriculum");
const TEKS_DATA_DIR = path.resolve(MONOREPO_ROOT, "data/teks");
const CAREERS_DATA_DIR = path.resolve(MONOREPO_ROOT, "data/careers");
const SIMULATIONS_DATA_DIR = path.resolve(MONOREPO_ROOT, "data/simulations");
const TEMPLATES_DIR = path.join(DATA_DIR, "templates");
const GENERATED_DIR = path.join(DATA_DIR, "generated");

// ─── CLI parser ─────────────────────────────────────────────────

function parseArgs() {
  const args = process.argv.slice(2);
  const force = args.includes("--force");
  const dryRun = args.includes("--dry-run");
  const pinecone = args.includes("--pinecone");

  let familyFilter: string | undefined;
  let gradeFilter: number | undefined;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--template" && args[i + 1]) {
      familyFilter = args[++i];
    } else if (arg === "--grade" && args[i + 1]) {
      gradeFilter = parseInt(args[++i], 10);
    } else if (arg === "--help") {
      console.log(`
Curriculum Seed Script

Usage: prisma db seed [-- options]

Options:
  --template <family>   Seed only this template family (default: all)
  --grade <6-12>        Seed only this grade level (default: all)
  --pinecone            Also seed TEKS embeddings to Pinecone (requires OPENAI_API_KEY + PINECONE_API_KEY)
  --dry-run             Show what would be seeded without writing
  --force               Overwrite existing records (upsert mode)
  --help                Show this help

Examples:
  prisma db seed
  prisma db seed -- --template 36-weeks --grade 10
  prisma db seed -- --pinecone
  prisma db seed -- --dry-run
  prisma db seed -- --force
      `.trim());
      process.exit(0);
    }
  }

  if (gradeFilter !== undefined && (gradeFilter < 6 || gradeFilter > 12)) {
    console.error("Error: --grade must be between 6 and 12");
    process.exit(1);
  }

  return { force, dryRun, pinecone, familyFilter, gradeFilter };
}

// ─── Main ───────────────────────────────────────────────────────

async function main() {
  // ── NODE_ENV guard ──────────────────────────────────────────
  const NODE_ENV = process.env.NODE_ENV;
  if (!NODE_ENV) {
    throw new Error(
      "NODE_ENV must be set. Add NODE_ENV=development to your .env file, then run: npx prisma db seed",
    );
  }

  const opts = parseArgs();

  console.log("\n=== Curriculum Seed ===\n");
  console.log(`NODE_ENV=${NODE_ENV}\n`);
  if (opts.dryRun) console.log("--- DRY RUN ---\n");
  if (opts.force) console.log("--- FORCE MODE: existing records will be updated ---\n");
  if (opts.familyFilter) console.log(`Filter: family=${opts.familyFilter}`);
  if (opts.gradeFilter) console.log(`Filter: grade=${opts.gradeFilter}`);

  const { prisma } = await import("./client.js");

  try {
    // Phase 0: TEKS standards (prerequisite for curriculum)
    console.log("\nPhase 0: TEKS Standards");
    if (opts.pinecone) console.log("  [teks] Pinecone seeding enabled\n");
    const tk = await seedTeks(prisma, TEKS_DATA_DIR, {
      force: opts.force,
      dryRun: opts.dryRun,
      seedPinecone: opts.pinecone,
    });
    console.log(`  → ${tk.inserted} inserted, ${tk.skipped} skipped\n`);

    // Phase 1: Template structure
    console.log("Phase 1: Template structure");
    const t = await seedTemplates(prisma, TEMPLATES_DIR, {
      force: opts.force,
      dryRun: opts.dryRun,
      familyFilter: opts.familyFilter,
    });
    console.log(`  → ${t.created} created, ${t.skipped} skipped\n`);

    // Phase 2: Lessons
    console.log("Phase 2: Lessons");
    const l = await seedLessons(prisma, GENERATED_DIR, {
      force: opts.force,
      dryRun: opts.dryRun,
      familyFilter: opts.familyFilter,
      gradeFilter: opts.gradeFilter,
    });
    console.log(
      `  → ${l.inserted} inserted, ${l.skipped} skipped, ${l.errors} errors\n`,
    );

    // Phase 3: Assessments
    console.log("Phase 3: Quizzes & Tests");
    const a = await seedAssessments(prisma, GENERATED_DIR, {
      force: opts.force,
      dryRun: opts.dryRun,
      familyFilter: opts.familyFilter,
      gradeFilter: opts.gradeFilter,
    });
    console.log(
      `  → ${a.inserted} inserted, ${a.skipped} skipped, ${a.errors} errors\n`,
    );

    // Phase 4: Careers
    console.log("Phase 4: Career Exploration Data");
    const c = await seedCareers(prisma, CAREERS_DATA_DIR, {
      force: opts.force,
      dryRun: opts.dryRun,
    });
    console.log(
      `  → ${c.created} created, ${c.updated} updated, ${c.skipped} skipped, ${c.errors} errors\n`,
    );

    // Phase 4b: Ready-made work simulations (independent of NODE_ENV — these
    // are product content, not dev fixtures). Skipped automatically when
    // data/simulations/ doesn't exist or is empty.
    console.log("Phase 4b: Ready-made Work Simulations");
    const ws = await seedWorkSimulations(prisma, SIMULATIONS_DATA_DIR, {
      force: opts.force,
      dryRun: opts.dryRun,
    });
    console.log(
      `  → ${ws.inserted} inserted, ${ws.updated} updated, ${ws.skipped} skipped\n`,
    );

    // Phase 5: Dev users, org, classes, enrollments (development only)
    if (NODE_ENV === "development") {
      console.log("Phase 5: Dev Users & Classes");
      const u = await seedUsers(prisma);
      console.log(
        `  → ${u.admins} admin, ${u.users} users, ${u.classes} classes, ${u.enrollments} enrollments, ${u.curriculumClones} curriculum clones\n`,
      );

      // Phase 6: SSO configuration (requires provider credentials in env)
      console.log("Phase 6: SSO Configuration");
      const sso = await seedSso(prisma);
      if (sso) {
        console.log(
          `  → ${sso.configs} configs, ${sso.domains} domains, ${sso.roleMappings} mappings, ${sso.identities} identities, ${sso.scimConfigs} SCIM, ${sso.auditLogs} audit logs\n`,
        );
      } else {
        console.log("  → skipped (no provider credentials in env)\n");
      }

      // Phase 7: Student dashboard filler data
      console.log("Phase 7: Student Dashboard Data");
      const sd = await seedStudentDashboard(prisma);
      console.log(
        `  → ${sd.students} students seeded, ${sd.sessions} total sessions\n`,
      );
    } else {
      console.log("Phase 5: Skipping dev user seed (NODE_ENV=%s)\n", NODE_ENV);
      console.log("Phase 6: Skipping SSO seed (NODE_ENV=%s)\n", NODE_ENV);
    }

    console.log("=== Seed complete ===");
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error("\nSeed failed:", err);
  process.exit(1);
});
