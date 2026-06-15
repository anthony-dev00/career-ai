# TEKS standards seeding

How to populate the TEKS (Texas Essential Knowledge and Skills) standards data that the curriculum system depends on. TEKS seeding is integrated into the main Prisma seed script — no separate tools needed.

---

## Why this matters

The curriculum system references TEKS standards for every lesson and question. Two data stores must be populated before curriculum features work:

| Store | Table / Index | Purpose |
| --- | --- | --- |
| **Postgres** | `teks_standards` | Relational FK references from `curriculum_lessons`, `curriculum_questions`, and their class-level counterparts |
| **Pinecone** | `teks-standards-v1` | Semantic search via `queryTeksStandards()` — finds grade-appropriate standards by topic description |

---

## Prerequisites

| Requirement | Notes |
| --- | --- |
| Database schema applied | Run `pnpm db:push` or `pnpm db:migrate` first — the `teks_standards` table must exist |
| TEA CSV data | Already committed to `data/teks/` — no download needed |
| `DATABASE_URL` | Required for Postgres seeding (always) |
| `OPENAI_API_KEY` | Only needed with `--pinecone` flag |
| `PINECONE_API_KEY` | Only needed with `--pinecone` flag |

---

## Quick start

All TEKS seeding runs through `prisma db seed`. No separate `.env` or directory needed.

### Postgres only (recommended first step)

Fast, no external API keys needed:

```bash
prisma db seed
```

Phase 0 of the seed script parses ~38,400 TEKS records from `data/teks/` and upserts them into `teks_standards`. Idempotent — skips if already seeded.

### With Pinecone (vector embeddings)

```bash
prisma db seed -- --pinecone
```

This does everything above plus embeds all records with OpenAI's `text-embedding-3-small` (1536 dimensions) and upserts to the Pinecone index. Costs approximately $0.05. Requires `OPENAI_API_KEY` and `PINECONE_API_KEY` in `packages/db/.env`.

### Preview with a dry run

```bash
prisma db seed -- --dry-run
```

### Force re-seed (update existing records)

```bash
prisma db seed -- --force
prisma db seed -- --force --pinecone
```

---

## CLI reference

All options are passed to `prisma db seed` after `--`:

| Option | Description |
| --- | --- |
| `--pinecone` | Also seed TEKS embeddings to Pinecone (requires `OPENAI_API_KEY` + `PINECONE_API_KEY`) |
| `--template <family>` | Seed only this template family (Phase 1+) |
| `--grade <6-12>` | Seed only this grade level (Phase 2+) |
| `--dry-run` | Show what would be seeded without writing |
| `--force` | Overwrite existing records (upsert mode) |
| `--help` | Print help |

---

## How it works

```mermaid
flowchart TD
    CSV["TEA Simplified CSVs<br/><small>data/teks/</small>"] --> Parse["seed/teks.ts<br/><small>Parse → TeksRecord[]</small>"]
    Parse --> Dedup["Deduplicate by code"]
    Dedup --> DryRun{"--dry-run?"}
    DryRun -->|Yes| Stats["Print stats"]
    DryRun -->|No| DB["Postgres<br/><small>Prisma createMany</small>"]
    DB --> PineconeCheck{"--pinecone?"}
    PineconeCheck -->|Yes| PC["Pinecone<br/><small>OpenAI embed → upsert</small>"]
    PineconeCheck -->|No| Done["Phase 1: Templates →"]
    PC --> Done
```

### Data source

The `data/teks/` directory contains 11 chapter subdirectories downloaded from [teks.texasgateway.org](https://teks.texasgateway.org/). Each chapter contains four CSV formats — only the **Simplified** CSV is used.

| Chapter | Subject | Records |
| --- | --- | --- |
| 110 | English Language Arts | ~2,300 |
| 111 | Mathematics | ~1,500 |
| 112 | Science | ~1,400 |
| 113 | Social Studies | ~2,200 |
| 114 | Languages Other Than English | ~800 |
| 115 | Health Education | ~1,000 |
| 116 | Physical Education | ~700 |
| 117 | Fine Arts | ~2,000 |
| 120 | Other TEKS | ~230 |
| 126 | Technology Applications | ~480 |
| 127 | Career Development and CTE | ~25,700 |

### Grade derivation

Grade levels are derived differently by subject:

- **K-8 subjects** (ELA, Math, Science, etc.) — one section per grade, mapped via a static lookup table
- **CTE** (Chapter 127) — hundreds of course sections with varying grade ranges, extracted dynamically from "General Requirements" statement text (e.g. *"students in Grades 9-12"*)

Each record stores a human-readable `gradeLevel` string and numeric `gradeMin`/`gradeMax` values for Pinecone range queries.

### Postgres seeding

Uses Prisma `createMany` with `skipDuplicates` for fast bulk inserts. In `--force` mode, individual upserts update existing records. Records are batched in groups of 200.

### Pinecone embedding

Embeds each record's combined text (code, subject, grade, domain, statement) using OpenAI's `text-embedding-3-small` model at 1536 dimensions. Vectors are upserted to Pinecone in batches of 250 with concurrency of 50. Includes retry with exponential backoff for rate limits.

---

## Web app integration

The web app queries TEKS standards through `apps/web/src/lib/curriculum/teks-rag.ts`:

```typescript
import { queryTeksStandards } from "@/lib/curriculum/teks-rag";

// Semantic search with grade + subject filtering
const standards = await queryTeksStandards("career readiness skills", {
  filter: { grade: 10, subject: "CTE" },
  topK: 5,
});
```

This function:

1. Checks that `teks_standards` is populated (throws if empty)
2. Embeds the query topic with the same model used during seeding
3. Queries the Pinecone index with optional metadata filters
4. Returns ranked `TeksMatch[]` results with codes, descriptions, and similarity scores

### Filter options

| Filter | Type | Example | Behavior |
| --- | --- | --- | --- |
| `grade` | `number` | `10` | Numeric range match — catches "9-12", "10-11", etc. via `gradeMin`/`gradeMax` |
| `gradeLevel` | `string \| string[]` | `"6"`, `["6", "7", "8"]` | Exact string match on the grade level field |
| `subject` | `string \| string[]` | `"CTE"`, `["ELA", "Math"]` | Subject area filter |
| `chapter` | `string \| string[]` | `"127"` | TAC chapter number |
| `bloom` | `string \| string[]` | `"apply"` | Bloom's taxonomy level |
| `itemType` | `string \| string[]` | `"Student Expectation"` | TEKS hierarchy type |

---

## Troubleshooting

| Problem | Cause | Solution |
| --- | --- | --- |
| `teks_standards table is empty` at runtime | Table exists but has no rows | Run `prisma db seed` |
| `relation "teks_standards" does not exist` | Schema not applied | Run `pnpm db:push` or `pnpm db:migrate` |
| `No Simplified CSV files found` | Data directory is empty | CSVs should be in `data/teks/`. If missing, download from [teks.texasgateway.org](https://teks.texasgateway.org/) |
| `OPENAI_API_KEY is required` | Missing env var for Pinecone | Add `OPENAI_API_KEY` to `packages/db/.env` or remove `--pinecone` flag |
| Low grade coverage | Expected for some chapters | CTE achieves ~98.6% via dynamic extraction. Other subjects use static mapping. |

---

**Related:** [Database operations](Database%20operations.md) | [Database setup](../Getting-started/Database%20setup.md) | [Data model](../Architecture/Data%20model.md)
