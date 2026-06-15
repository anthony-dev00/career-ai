/**
 * Shared seed logger with color-coded output and stats tracking.
 * Used across all seed modules for consistent formatting.
 */

// ─── Colors ─────────────────────────────────────────────────────

const C = {
  reset: "\x1b[0m",
  dim: "\x1b[2m",
  bold: "\x1b[1m",
  green: "\x1b[32m",
  yellow: "\x1b[33m",
  red: "\x1b[31m",
  cyan: "\x1b[36m",
  magenta: "\x1b[35m",
} as const;

// ─── Stats ──────────────────────────────────────────────────────

export interface EntityStats {
  created: number;
  skipped: number;
  errors: number;
}

export interface SeedStats {
  [entity: string]: EntityStats;
}

export function createEntityStats(): EntityStats {
  return { created: 0, skipped: 0, errors: 0 };
}

export function createSeedStats(...entities: string[]): SeedStats {
  const stats: SeedStats = {};
  for (const e of entities) {
    stats[e] = createEntityStats();
  }
  return stats;
}

export function mergeStats(target: SeedStats, source: SeedStats): void {
  for (const [key, val] of Object.entries(source)) {
    if (!target[key]) {
      target[key] = createEntityStats();
    }
    target[key].created += val.created;
    target[key].skipped += val.skipped;
    target[key].errors += val.errors;
  }
}

// ─── Logger ─────────────────────────────────────────────────────

export const log = {
  header: (msg: string) =>
    console.log(`\n${C.bold}${C.cyan}═══ ${msg} ═══${C.reset}`),

  phase: (num: number, msg: string) =>
    console.log(`\n${C.bold}Phase ${num}:${C.reset} ${msg}`),

  created: (entity: string, detail: string) =>
    console.log(
      `  ${C.green}✓ created${C.reset} ${C.dim}${entity}${C.reset} ${detail}`,
    ),

  skipped: (entity: string, detail: string) =>
    console.log(
      `  ${C.yellow}○ exists ${C.reset} ${C.dim}${entity}${C.reset} ${detail}`,
    ),

  updated: (entity: string, detail: string) =>
    console.log(
      `  ${C.magenta}↻ updated${C.reset} ${C.dim}${entity}${C.reset} ${detail}`,
    ),

  error: (entity: string, detail: string, err: unknown) =>
    console.error(
      `  ${C.red}✗ error  ${C.reset} ${C.dim}${entity}${C.reset} ${detail}: ${err instanceof Error ? err.message : String(err)}`,
    ),

  info: (msg: string) => console.log(`  ${C.dim}${msg}${C.reset}`),

  warn: (msg: string) =>
    console.log(`  ${C.yellow}⚠ ${msg}${C.reset}`),

  summary: (stats: SeedStats, durationMs: number) => {
    console.log(`\n${C.bold}${C.cyan}═══ Seed Summary ═══${C.reset}`);

    const entries = Object.entries(stats).filter(
      ([, s]) => s.created > 0 || s.skipped > 0 || s.errors > 0,
    );

    if (entries.length === 0) {
      console.log(`  ${C.dim}Nothing to seed${C.reset}`);
    } else {
      console.log(
        `  ${"Entity".padEnd(14)} ${"Created".padStart(8)} ${"Skipped".padStart(8)} ${"Errors".padStart(8)}`,
      );
      console.log(`  ${"─".repeat(42)}`);

      for (const [name, s] of entries) {
        const errStr =
          s.errors > 0
            ? `${C.red}${String(s.errors).padStart(8)}${C.reset}`
            : String(s.errors).padStart(8);
        console.log(
          `  ${name.padEnd(14)} ${C.green}${String(s.created).padStart(8)}${C.reset} ${C.yellow}${String(s.skipped).padStart(8)}${C.reset} ${errStr}`,
        );
      }
    }

    console.log(
      `\n  ${C.dim}Completed in ${(durationMs / 1000).toFixed(1)}s${C.reset}\n`,
    );
  },
};
