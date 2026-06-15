# Integration Test Migration Guide

> **When to read this:** before migrating a heavily-mocked route test in `apps/web/test/**/unit/api/**` to an integration test.

## Context

As part of [THO-134 / THO-166], the web app gained an integration test tier that runs against real Postgres (`localhost:5433`) + Redis via `pnpm test:integration`. 7 exemplar migrations have been merged:

- `pool-credits` (credits module)
- `unlock-unit`, `lesson-complete`, `test-submit`, `unit-detail`, `quiz-submit`, `manage-audit` (curriculum)
- `class-enroll` (dashboard)
- `admin-invite-accept` (admin)

~76 heavily-mocked route tests remain. They're intentionally **not** being migrated en masse — migrate them opportunistically when you touch the route, following the pattern below.

## When to migrate vs. keep unit

| Keep as unit test | Migrate to integration |
| --- | --- |
| Pure logic (scoring, formatting, parsing) | Anything that calls `prisma.*` beyond trivial `findUnique` |
| Single-table CRUD with 1-2 mocks | Multi-table transactions (`prisma.$transaction`) |
| No DB writes at all | Unique constraints, FK cascades, `P2002`/`P2034` handling |
| Deep mock of an external SDK (OpenAI, email) — the mock **is** the test | Access control that spans `User → OrgMember → Class → Enrollment` |

Rule of thumb: **if the test has more than ~4 `prisma.*.method.mockResolvedValue(...)` calls, it's a migration candidate.** The mocks are usually hiding bugs.

## The pattern

### 1. File placement

```
apps/web/test/<domain>/integration/api/<route-name>.test.ts
```

Delete the old file at `apps/web/test/<domain>/unit/api/<route-name>.test.ts` in the same commit.

### 2. Imports & mocks — the two things you still mock

```ts
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

// 1. Auth: getUser reads cookies; mock it.
vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

// 2. Cross-boundary side effects (email, notifications, external SDKs).
vi.mock("@/lib/server/notifications", () => ({
  notifyTeacher: vi.fn().mockResolvedValue(undefined),
}));

import { POST } from "@/app/api/.../route";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
```

**Do not mock:** `@/lib/prisma`, `@thorneai/db`, validation schemas, domain helpers. They are the unit under test.

### 3. Seeding — pick the right helper

| Scope | Helper | Example consumer |
| --- | --- | --- |
| Full student-in-classroom flow (curriculum, lessons, quizzes, tests) | `seedClassroom()` from `test/curriculum/helpers/seed-classroom.ts` | `unlock-unit.test.ts` |
| Org + admin + credits | Inline: `prisma.organization.create` + `prisma.organizationMember.create` + `prisma.creditPool.create` | `pool-credits.test.ts` |
| Single-user + admin row | Inline factories | `admin-invite-accept.test.ts` |

If you need a new shared fixture, put it in `apps/web/test/<domain>/helpers/`. Don't copy seed code into three files.

### 4. `beforeEach` — rely on the global reset

`vitest.integration.config.ts` runs `resetDatabase()` + `flushTestRedis()` between files via `test/integration.setup.ts`. You only need:

```ts
beforeEach(() => {
  vi.clearAllMocks();
});
```

Don't `prisma.*.deleteMany()` in your own hooks — the global setup handles it, and manual deletes fight the cascade ordering.

### 5. Request construction

```ts
function makeRequest(body: unknown): NextRequest {
  return new NextRequest("http://localhost/api/...", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
```

For route handlers with dynamic segments, remember Next's signature is `POST(req, { params })`.

### 6. Assertion style — hit the DB, not the mock

```ts
// ❌ Don't:
expect(prisma.admin.create).toHaveBeenCalledWith(...);

// ✅ Do:
const created = await prisma.admin.findUnique({ where: { email: invite.email } });
expect(created?.role).toBe("CONTENT_MANAGER");
expect(created?.status).toBe("ACTIVE");
```

The whole point of the migration is that we trust Prisma and assert on durable state.

## Checklist per file

- [ ] New file at `test/<domain>/integration/api/<name>.test.ts`
- [ ] Old unit file deleted (same commit)
- [ ] Only `getUser` + external-SDK boundaries mocked
- [ ] Seed via `seedClassroom` or inline factory — not copied
- [ ] `beforeEach(() => vi.clearAllMocks())` only, no manual DB cleanup
- [ ] At least one test asserts on DB state after the request
- [ ] Access control tested: 401 unauth, 403 wrong-role/wrong-org, 404 foreign resource
- [ ] Happy path + one failure mode per error branch in the route
- [ ] `pnpm test:integration` passes locally

## Known gotchas

1. **`Class.joinCode`** — not in the schema. Some old unit tests reference it; remove.
2. **`CurriculumTemplate.familySlug`** — unique on `(familySlug, daysPerWeek, iddMode)`. Generate a unique slug per test fixture.
3. **`CurriculumModelType`** — valid values are `SIX_WEEK`, not `FIVE_SIXTY_MINUTES` (old test bug).
4. **`StudentQuizSubmission`** has **no `attemptNumber`** — use staggered `submittedAt` for "latest" ordering.
5. **`normalizeQuestionOptions`** — when raw options lack an `id`, the route generates `${questionId}-opt-${idx}`. Match that in `selectedOptionId` payloads.
6. **`createAdminSession` / `createSession`** — these write cookies via the Next request context. Mock them; don't try to stub `cookies()`.
7. **`hashPassword`** — real scrypt is slow. Mock it if the test isn't about crypto.

## Running

```bash
# All integration tests for the web app:
pnpm --filter=web test:integration

# Single file:
pnpm --filter=web vitest run test/<path> --config=vitest.integration.config.ts
```

Integration tests require the test DB + Redis containers running:

```bash
docker-compose -f docker-compose.test.yml up -d
```

## Reference migrations

Look at these PRs / files for complete examples before writing your own:

- **Simple (1 table)** — `test/admin/integration/api/admin-invite-accept.test.ts`
- **Credits / transactions** — `test/dashboard/integration/credits/pool-credits.test.ts`
- **Multi-table with seedClassroom** — `test/curriculum/integration/api/unlock-unit.test.ts`
- **Complex write path** — `test/curriculum/integration/api/lesson-complete.test.ts`
- **Template cloning** — `test/dashboard/integration/api/curriculum/class-enroll-route.test.ts`

Start with the one closest to your route's shape.
