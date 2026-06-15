# Ready-made work simulations

JSON exports of every `ReadyMadeWorkSimulation` row from the production database, laid out by the natural unique key:

```
data/simulations/
├── <Career Cluster>/
│   ├── <Job Role>/
│   │   ├── 1-<slug>.json     ← variantIndex 1
│   │   └── 2-<slug>.json     ← variantIndex 2
│   └── <Other Job Role>/
│       └── 1-<slug>.json
└── <Other Career Cluster>/
    └── …
```

Each JSON contains the simulation row + its current version's `payload`. Other historical versions are intentionally not exported — the seed creates a single fresh version row tied to this snapshot when imported.

## Populate from production

```bash
DATABASE_URL=postgresql://user:pass@prod-host:5432/db \
  pnpm tsx scripts/operations/export-work-simulations.ts
```

Use `--dry-run` to preview without writing. The script masks the password in its log line. Read-only — never writes back to the source.

## Seed any database from this folder

```bash
# whichever database DATABASE_URL points at
NODE_ENV=development pnpm --filter @thorneai/db prisma db seed -- --force
```

The work-simulations phase walks every `*.json` under this directory and upserts by `(cluster, role, variantIndex)`. The `--force` flag is required to overwrite existing rows; without it, only fresh inserts happen and existing rows are left untouched.

If `data/simulations/` is empty, the seed phase logs a no-op message and skips. Safe to commit an empty directory.
