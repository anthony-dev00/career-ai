/**
 * Phase 0: Seed TEKS standards from TEA Simplified CSV files.
 *
 * Parses CSV data from data/teks/ and upserts into the teks_standards table
 * via Prisma. Optionally embeds + upserts to Pinecone when --pinecone is passed.
 *
 * Postgres seeding requires no external API keys.
 * Pinecone seeding requires OPENAI_API_KEY and PINECONE_API_KEY.
 */
import fs from "node:fs";
import path from "node:path";

// ─── Types ─────────────────────────────────────────────────────

interface TeksRecord {
  code: string;
  statement: string;
  itemType: string;
  chapter: string;
  section: string;
  gradeLevel: string;
  gradeMin: number;
  gradeMax: number;
  subject: string;
  verb: string;
  bloom: string;
  domain: string;
}

// ─── Constants ─────────────────────────────────────────────────

const GRADE_MAP: Record<string, string> = {
  "110.2": "K", "110.3": "1", "110.4": "2", "110.5": "3",
  "110.6": "4", "110.7": "5",
  "110.22": "6", "110.23": "7", "110.24": "8",
  "110.36": "HS-English I", "110.37": "HS-English II",
  "110.38": "HS-English III", "110.39": "HS-English IV",
  "111.2": "K", "111.3": "1", "111.4": "2", "111.5": "3",
  "111.6": "4", "111.7": "5",
  "111.26": "6", "111.27": "7", "111.28": "8",
  "111.39": "HS-Algebra I", "111.40": "HS-Algebra II",
  "111.41": "HS-Geometry",
  "112.2": "K", "112.3": "1", "112.4": "2", "112.5": "3",
  "112.6": "4", "112.7": "5",
  "112.26": "6", "112.27": "7", "112.28": "8",
  "112.42": "HS-Biology", "112.43": "HS-Chemistry",
  "112.44": "HS-IPC", "112.45": "HS-Physics",
  "113.2": "K", "113.3": "1", "113.4": "2", "113.5": "3",
  "113.6": "4", "113.7": "5",
  "113.18": "6", "113.19": "7", "113.20": "8",
  "113.41": "HS-US History", "113.42": "HS-World History",
  "113.43": "HS-World Geography", "113.44": "HS-Government",
  "114.2": "HS-LOTE Level I", "114.3": "HS-LOTE Level II",
  "114.4": "HS-LOTE Level III",
  "115.2": "K", "115.3": "1", "115.4": "2", "115.5": "3",
  "115.6": "4", "115.7": "5", "115.22": "6", "115.23": "7", "115.24": "8",
  "116.2": "K", "116.3": "1", "116.4": "2", "116.5": "3",
  "116.6": "4", "116.7": "5", "116.22": "6", "116.23": "7", "116.24": "8",
  "117.102": "K", "117.103": "1", "117.104": "2", "117.105": "3",
  "117.106": "4", "117.107": "5",
  "126.2": "K-2", "126.3": "3-5", "126.7": "6-8",
  "128.2": "K", "128.3": "1", "128.4": "2", "128.5": "3",
  "128.6": "4", "128.7": "5",
};

const SUBJECT_MAP: Record<string, string> = {
  "110": "ELA", "111": "Math", "112": "Science", "113": "Social Studies",
  "114": "LOTE", "115": "Health", "116": "PE", "117": "Fine Arts",
  "120": "Other TEKS", "126": "Technology Applications",
  "127": "CTE", "128": "Spanish Language Arts", "130": "CTE-Trade & Industrial",
};

const BLOOM_LEVELS: Record<string, string[]> = {
  remember:   ["identify", "list", "name", "recognize", "recall", "define", "label", "state", "match", "select"],
  understand: ["describe", "explain", "discuss", "summarize", "paraphrase", "classify", "compare", "distinguish", "interpret", "infer", "predict", "restate"],
  apply:      ["use", "demonstrate", "solve", "apply", "calculate", "compute", "practice", "employ", "estimate", "develop"],
  analyze:    ["analyze", "examine", "differentiate", "organize", "investigate", "determine", "contrast", "categorize"],
  evaluate:   ["evaluate", "justify", "critique", "assess", "judge", "defend", "argue", "support", "recommend"],
  create:     ["create", "design", "compose", "construct", "produce", "write", "generate", "plan", "formulate", "synthesize"],
};

const BLOOM_MAP: Record<string, string> = {};
for (const [level, verbs] of Object.entries(BLOOM_LEVELS)) {
  for (const v of verbs) BLOOM_MAP[v] = level;
}

const EMBED_MODEL = "text-embedding-3-small";
const EMBED_DIMENSIONS = 1536;
const EMBED_BATCH_SIZE = 2048;
const PINECONE_BATCH_SIZE = 250;
const PINECONE_CONCURRENCY = 50;

// ─── CSV Parsing ───────────────────────────────────────────────

function parseCsvLine(line: string): string[] {
  const fields: string[] = [];
  let current = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"') {
        if (i + 1 < line.length && line[i + 1] === '"') { current += '"'; i++; }
        else inQuotes = false;
      } else current += ch;
    } else {
      if (ch === '"') inQuotes = true;
      else if (ch === ",") { fields.push(current); current = ""; }
      else current += ch;
    }
  }
  fields.push(current);
  return fields;
}

function parseCsv(text: string): Record<string, string>[] {
  const lines = text.split("\n");
  if (lines.length === 0) return [];
  const headers = parseCsvLine(lines[0]).map((h) => h.trim());
  const rows: Record<string, string>[] = [];
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    const values = parseCsvLine(line);
    const row: Record<string, string> = {};
    for (let j = 0; j < headers.length; j++) {
      row[headers[j]] = (values[j] || "").trim();
    }
    rows.push(row);
  }
  return rows;
}

function formatTeksCode(teksId: string): string {
  const parts = teksId.split(".");
  if (parts.length < 3) return `§${teksId}`;
  const base = `§${parts[0]}.${parts[1]}`;
  const subs = parts.slice(2).map((p) => `(${p})`).join("");
  return `${base}${subs}`;
}

function extractGradeFromStatement(statement: string): string | null {
  const andMatch = statement.match(/Grades?\s+(\d+)\s+and\s+(\d+)/i);
  if (andMatch) return `${andMatch[1]}-${andMatch[2]}`;
  const rangeMatch = statement.match(/Grades?\s+(\d+)\s*[-–]\s*(\d+)/i);
  if (rangeMatch) return `${rangeMatch[1]}-${rangeMatch[2]}`;
  const singleMatch = statement.match(/Grade\s+(\d+)/i);
  if (singleMatch) return singleMatch[1];
  return null;
}

function gradeToNum(g: string): number {
  if (g.toUpperCase() === "K") return 0;
  const n = parseInt(g, 10);
  return Number.isFinite(n) ? n : -1;
}

function parseGradeRange(gradeLevel: string): { min: number; max: number } {
  if (!gradeLevel) return { min: -1, max: -1 };
  if (gradeLevel.startsWith("HS-") || gradeLevel.startsWith("CTE-")) return { min: 9, max: 12 };
  const rangeMatch = gradeLevel.match(/^([K\d]+)\s*-\s*(\d+)$/i);
  if (rangeMatch) return { min: gradeToNum(rangeMatch[1]), max: gradeToNum(rangeMatch[2]) };
  const n = gradeToNum(gradeLevel);
  if (n >= 0) return { min: n, max: n };
  return { min: -1, max: -1 };
}

function parseSimplifiedCsv(filePath: string): TeksRecord[] {
  const text = fs.readFileSync(filePath, "utf-8");
  const rows = parseCsv(text);
  const records: TeksRecord[] = [];

  // Pass 1a: Dynamic grade map from "General Requirements"
  const dynamicGradeMap = new Map<string, string>();
  for (const row of rows) {
    const teksId = row["TEKS ID"] || "";
    const itemType = row["Type"] || "";
    const statement = row["Statement"] || "";
    if (itemType === "General Requirements" && teksId && statement) {
      const grade = extractGradeFromStatement(statement);
      if (grade) {
        const parts = teksId.split(".");
        const section = parts.length >= 2 ? `${parts[0]}.${parts[1]}` : "";
        if (section) dynamicGradeMap.set(section, grade);
      }
    }
  }

  // Pass 1b: K&S statements for domain derivation
  const ksStatements = new Map<string, string>();
  for (const row of rows) {
    const teksId = row["TEKS ID"] || "";
    const itemType = row["Type"] || "";
    const statement = row["Statement"] || "";
    if (itemType === "Knowledge and Skills" && teksId && statement) {
      ksStatements.set(teksId, statement);
    }
  }

  // Pass 2: Build all records
  for (const row of rows) {
    const teksId = row["TEKS ID"] || "";
    const statement = row["Statement"] || "";
    const itemType = row["Type"] || "";
    if (!teksId || !statement) continue;

    const parts = teksId.split(".");
    const chapter = parts[0] || "";
    const section = parts.length >= 2 ? `${parts[0]}.${parts[1]}` : "";
    const gradeLevel = GRADE_MAP[section] || dynamicGradeMap.get(section) || "";
    const { min: gradeMin, max: gradeMax } = parseGradeRange(gradeLevel);

    const firstWord = statement.split(/\s+/)[0] || "";
    const verb = firstWord.toLowerCase().replace(/[,;:]/g, "");
    const bloom = BLOOM_MAP[verb] || "";
    const parentId = parts.slice(0, -1).join(".");
    const domain = ksStatements.get(parentId) || "";

    records.push({
      code: formatTeksCode(teksId),
      statement,
      itemType,
      chapter,
      section,
      gradeLevel: gradeLevel || (null as any),
      gradeMin,
      gradeMax,
      subject: SUBJECT_MAP[chapter] || "",
      verb,
      bloom,
      domain,
    });
  }

  return records;
}

function findSimplifiedCsvs(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) results.push(...findSimplifiedCsvs(fullPath));
    else if (entry.isFile() && entry.name.endsWith(".csv") && entry.name.toLowerCase().includes("simplified")) {
      results.push(fullPath);
    }
  }
  return results.sort();
}

function buildEmbeddingText(std: TeksRecord): string {
  const parts: string[] = [`TEKS ${std.code}`];
  if (std.subject) parts.push(`Subject: ${std.subject}`);
  if (std.gradeLevel) parts.push(`Grade: ${std.gradeLevel}`);
  if (std.domain) parts.push(`Domain: ${std.domain}`);
  parts.push(std.statement);
  return parts.join(" | ");
}

// ─── Pinecone seeding ──────────────────────────────────────────

async function seedPinecone(records: TeksRecord[]): Promise<number> {
  const OpenAI = (await import("openai")).default;
  const { Pinecone } = await import("@pinecone-database/pinecone");

  const openaiKey = process.env.OPENAI_API_KEY;
  const pineconeKey = process.env.PINECONE_API_KEY;
  if (!openaiKey) throw new Error("OPENAI_API_KEY is required for Pinecone seeding");
  if (!pineconeKey) throw new Error("PINECONE_API_KEY is required for Pinecone seeding");

  const indexName = process.env.PINECONE_TEKS_INDEX_NAME ?? "teks-standards-v1";
  const openai = new OpenAI({ apiKey: openaiKey });
  const pinecone = new Pinecone({ apiKey: pineconeKey });

  async function embedBatch(texts: string[]): Promise<number[][]> {
    const res = await openai.embeddings.create({
      model: EMBED_MODEL,
      dimensions: EMBED_DIMENSIONS,
      input: texts,
    });
    return res.data.sort((a, b) => a.index - b.index).map((d) => d.embedding);
  }

  const texts = records.map(buildEmbeddingText);
  const index = pinecone.index(indexName);
  const embedBatches = Math.ceil(records.length / EMBED_BATCH_SIZE);

  console.log(`  [teks] Pinecone: embedding ${records.length} records (${embedBatches} API calls)...`);

  // Step 1: Embed all texts
  const allEmbeddings: number[][] = [];
  for (let i = 0; i < texts.length; i += EMBED_BATCH_SIZE) {
    const batchNum = Math.floor(i / EMBED_BATCH_SIZE) + 1;
    const batchTexts = texts.slice(i, i + EMBED_BATCH_SIZE);
    process.stdout.write(`  [teks] Embed batch ${batchNum}/${embedBatches} (${batchTexts.length} texts)... `);
    const embeddings = await embedBatch(batchTexts);
    allEmbeddings.push(...embeddings);
    console.log("done");
  }

  // Step 2: Build vectors and upsert
  const allVectors = records.map((std, i) => ({
    id: std.code.replace(/[^\x20-\x7E]/g, ""),
    values: allEmbeddings[i],
    metadata: {
      code: std.code,
      statement: std.statement,
      itemType: std.itemType,
      chapter: std.chapter,
      section: std.section,
      gradeLevel: std.gradeLevel,
      gradeMin: std.gradeMin,
      gradeMax: std.gradeMax,
      subject: std.subject,
      verb: std.verb,
      bloom: std.bloom,
      domain: std.domain,
    },
  }));

  const batches: typeof allVectors[] = [];
  for (let i = 0; i < allVectors.length; i += PINECONE_BATCH_SIZE) {
    batches.push(allVectors.slice(i, i + PINECONE_BATCH_SIZE));
  }

  console.log(`  [teks] Upserting to Pinecone "${indexName}" (${batches.length} batches, concurrency ${PINECONE_CONCURRENCY})...`);

  async function upsertWithRetry(batch: typeof allVectors) {
    for (let attempt = 0; attempt < 5; attempt++) {
      try { await index.upsert(batch); return; }
      catch (err: unknown) {
        const is429 = err instanceof Error && err.message.includes("429");
        if (!is429 || attempt === 4) throw err;
        await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
      }
    }
  }

  let upserted = 0;
  for (let i = 0; i < batches.length; i += PINECONE_CONCURRENCY) {
    const window = batches.slice(i, i + PINECONE_CONCURRENCY);
    const windowEnd = Math.min(i + PINECONE_CONCURRENCY, batches.length);
    process.stdout.write(`  [teks] Upsert batches ${i + 1}–${windowEnd}/${batches.length}... `);
    await Promise.all(window.map((batch) => upsertWithRetry(batch)));
    const windowVectors = window.reduce((sum, b) => sum + b.length, 0);
    upserted += windowVectors;
    console.log(`done (${upserted}/${allVectors.length})`);
  }

  return upserted;
}

// ─── Main seed function ────────────────────────────────────────

const DB_BATCH_SIZE = 200;

export interface SeedTeksOptions {
  force: boolean;
  dryRun: boolean;
  seedPinecone: boolean;
}

export async function seedTeks(
  prisma: any,
  teksDataDir: string,
  opts: SeedTeksOptions,
): Promise<{ inserted: number; skipped: number }> {
  // Check if already seeded (fast path)
  if (!opts.force) {
    const count = await prisma.teksStandard.count({ take: 1 });
    if (count > 0) {
      if (opts.seedPinecone) {
        console.log("  [teks] Postgres already seeded — skipping DB, proceeding to Pinecone...");
      } else {
        console.log("  [teks] Already seeded — skipping (use --force to re-seed)");
        return { inserted: 0, skipped: 1 };
      }
    }
  }

  if (!fs.existsSync(teksDataDir)) {
    console.log(`  [teks] No TEKS data directory found at ${teksDataDir}`);
    return { inserted: 0, skipped: 0 };
  }

  const csvFiles = findSimplifiedCsvs(teksDataDir);
  if (csvFiles.length === 0) {
    console.log(`  [teks] No Simplified CSV files found in ${teksDataDir}`);
    return { inserted: 0, skipped: 0 };
  }

  console.log(`  [teks] Found ${csvFiles.length} CSV files`);

  // Parse all CSVs
  const allRecords: TeksRecord[] = [];
  for (const filePath of csvFiles) {
    allRecords.push(...parseSimplifiedCsv(filePath));
  }

  // Deduplicate by code
  const deduped = [...new Map(allRecords.map((r) => [r.code, r])).values()];
  console.log(`  [teks] Parsed ${allRecords.length} records → ${deduped.length} unique`);

  if (opts.dryRun) {
    console.log(`  [teks] Would upsert ${deduped.length} TEKS standards to Postgres`);
    if (opts.seedPinecone) console.log(`  [teks] Would embed + upsert ${deduped.length} vectors to Pinecone`);
    return { inserted: 0, skipped: deduped.length };
  }

  // ── Postgres seeding ──
  const needsDbSeed = opts.force || (await prisma.teksStandard.count({ take: 1 })) === 0;
  let inserted = 0;

  if (needsDbSeed) {
    const totalBatches = Math.ceil(deduped.length / DB_BATCH_SIZE);
    for (let i = 0; i < deduped.length; i += DB_BATCH_SIZE) {
      const batch = deduped.slice(i, i + DB_BATCH_SIZE);
      const batchNum = Math.floor(i / DB_BATCH_SIZE) + 1;

      if (opts.force) {
        for (const record of batch) {
          await prisma.teksStandard.upsert({
            where: { code: record.code },
            create: {
              code: record.code,
              chapter: record.chapter,
              section: record.section,
              description: record.statement,
              gradeLevel: record.gradeLevel || null,
            },
            update: {
              chapter: record.chapter,
              section: record.section,
              description: record.statement,
              gradeLevel: record.gradeLevel || null,
            },
          });
        }
      } else {
        await prisma.teksStandard.createMany({
          data: batch.map((r) => ({
            code: r.code,
            chapter: r.chapter,
            section: r.section,
            description: r.statement,
            gradeLevel: r.gradeLevel || null,
          })),
          skipDuplicates: true,
        });
      }

      inserted += batch.length;
      console.log(`  [teks] DB batch ${batchNum}/${totalBatches} (${batch.length} rows) done`);
    }
  } else {
    console.log("  [teks] Postgres already populated — skipping DB writes");
  }

  // ── Pinecone seeding (opt-in) ──
  if (opts.seedPinecone) {
    const count = await seedPinecone(deduped);
    console.log(`  [teks] Pinecone done: ${count} vectors upserted`);
  }

  return { inserted, skipped: 0 };
}
