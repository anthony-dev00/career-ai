# Testing

How to write and run tests across the monorepo.

---

## Test matrix

| App | Framework | Config | Test location | Command |
| --- | --- | --- | --- | --- |
| `apps/web` (unit) | Vitest | `apps/web/vitest.config.ts` | `apps/web/test/**/unit/**/*.test.ts` | `pnpm test:unit` |
| `apps/web` (E2E) | Playwright | `apps/web/playwright.config.ts` | `apps/web/test/**/e2e/**/*.spec.ts` | `pnpm test:e2e` |
| `apps/service` | pytest | `apps/service/pytest.ini` | `apps/service/test/` | `venv/bin/python -m pytest test` |

---

## Unit tests — Vitest (web)

### Configuration

```typescript
// apps/web/vitest.config.ts (key settings)
{
  test: {
    globals: true,        // test(), expect() available without import
    environment: "node",  // runs in Node, not jsdom
    include: ["test/**/unit/**/*.test.{ts,tsx}"],
    css: false,           // don't process CSS
  },
  resolve: {
    alias: { "@": "./src" },  // same path alias as Next.js
  },
}
```

### Writing a unit test

```typescript
// apps/web/test/<feature>/unit/lib/my-logic.test.ts
import assert from "node:assert/strict";
import { calculateScore } from "@/lib/scoring/calculate-score";

test("returns 0 for empty input", () => {
  const result = calculateScore([]);
  assert.equal(result, 0);
});

test("weighs experience section at 2x", () => {
  const result = calculateScore([
    { section: "experience", score: 80 },
    { section: "education", score: 60 },
  ]);
  assert.ok(result > 70, `Expected > 70, got ${result}`);
});
```

**Conventions:**
- Use `node:assert/strict` for assertions (project convention, not a test library)
- Group related tests in the same file
- Test file mirrors the source path: `src/lib/scoring/` → `test/<feature>/unit/lib/scoring.test.ts`
- Test pure functions and business logic — not React rendering (that's what E2E is for)

### What to unit test

| Test | Don't test |
| --- | --- |
| Business logic and data transformations | React component rendering |
| API route handler logic | UI layout and styling |
| Zod schema validation | Third-party library internals |
| Utility functions | Database queries (use integration tests) |
| Complex conditional logic | Simple pass-through functions |

### Running

```bash
# All unit tests
pnpm test:unit

# Web-only
pnpm --filter web run test:unit

# Watch mode (during development)
cd apps/web && npx vitest --watch
```

---

## E2E tests — Playwright (web)

### Configuration

```typescript
// apps/web/playwright.config.ts (key settings)
{
  testDir: "test",
  testMatch: "**/e2e/**/*.spec.ts",
  timeout: 30_000,
  // Curriculum E2E uses a local global setup and runs serially.
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: process.env.ADMIN_E2E_BASE_URL || "http://127.0.0.1:3000",
  },
  globalSetup: "./test/curriculum/global-setup.mjs",
  testIgnore: process.env.ADMIN_E2E_BASE_URL
    ? ["test/curriculum/e2e/**/*.spec.ts"]
    : undefined,
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"] } },
  ],
  // Auto-starts dev server unless ADMIN_E2E_BASE_URL is set
  webServer: {
    command: "pnpm --filter web run dev",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: true,
  },
}
```

### Writing an E2E test

```typescript
// apps/web/test/admin/e2e/auth/admin-auth.spec.ts
import { expect, test } from "@playwright/test";

test("unauthenticated admin dashboard redirects to login", async ({ page }) => {
  await page.goto("/admin/dashboard");
  await expect(page).toHaveURL(/\/admin\/login/);
});

test("admin login page renders", async ({ page }) => {
  await page.goto("/admin/login");
  await expect(
    page.getByRole("heading", { name: "Admin login" })
  ).toBeVisible();
});

test("organization list loads", async ({ page }) => {
  // Assumes authenticated — use a setup fixture for login
  await page.goto("/admin/organizations");
  await expect(page.getByRole("table")).toBeVisible();
});
```

**Conventions:**
- Use role-based selectors (`getByRole`, `getByLabel`) over CSS selectors
- Test user-visible behavior, not implementation details
- One assertion per test when possible
- Use page object pattern for complex flows

### Running

```bash
# Run all E2E tests (auto-starts dev server)
pnpm test:e2e

# Run with UI mode (interactive debugging)
cd apps/web && npx playwright test --ui

# Run a specific test file
cd apps/web && npx playwright test test/admin/e2e/auth/admin-auth.spec.ts

# View test report after run
cd apps/web && npx playwright show-report
```

### E2E with a running server

If you already have the dev server running, set the env var to skip auto-start:

```bash
ADMIN_E2E_BASE_URL=http://localhost:3000 pnpm test:e2e
```

### Curriculum E2E notes

- The curriculum Playwright suite uses a local global setup that seeds deterministic
  fixtures into the local database.
- Local curriculum runs are serialized (`workers: 1`, `fullyParallel: false`) to
  avoid fixture mutation races.
- When `ADMIN_E2E_BASE_URL` points at a non-local host, curriculum E2E specs are
  skipped because they depend on locally seeded fixtures and local test accounts.
- Remote runs should be used for the existing non-curriculum E2E suites only unless
  equivalent remote fixture accounts/data are configured explicitly.

---

## Python tests — pytest (service)

### Configuration

```ini
# apps/service/pytest.ini
[pytest]
testpaths = test
asyncio_default_fixture_loop_scope = function
filterwarnings =
    ignore:builtin type .* has no __module__ attribute:DeprecationWarning
    ignore:Support for class-based `config` is deprecated:DeprecationWarning
    ignore:Pydantic V1 style `@validator` validators are deprecated:DeprecationWarning
```

### Writing a Python test

**Simple unit test:**

```python
# apps/service/test/app/test_docs_disabled.py
from app.main import app

def test_fastapi_docs_routes_are_disabled():
    routes = {route.path for route in app.routes}
    assert app.docs_url is None
    assert "/docs" not in routes
```

**Async test with mocking:**

```python
# apps/service/test/lib/common/test_openai_client.py
import pytest

@pytest.mark.asyncio
async def test_fake_structured_response(monkeypatch):
    monkeypatch.setenv("OPENAI_FAKE", "1")

    from app.lib.common.openai_client import OpenAIClient
    client = OpenAIClient()

    response = await client.response_structured(
        instructions="test",
        input_text="test input",
        schema=TestSchema,
    )
    assert response.output_text == "fake-response"
```

**Testing async generators:**

```python
@pytest.mark.asyncio
async def test_orchestrator_streams_progress(monkeypatch):
    # Mock dependencies
    monkeypatch.setattr(orchestrator, "extract_pdf", mock_extract)

    cancel = asyncio.Event()
    results = []
    async for event in orchestrator.run(session_id, cancel):
        results.append(event)

    assert any(e["type"] == "complete" for e in results)
```

**Conventions:**
- Use `@pytest.mark.asyncio` for async tests
- Use `monkeypatch` for environment variables and attribute mocking
- Use `conftest.py` for shared fixtures
- Set `OPENAI_FAKE=1` to mock OpenAI calls in tests

### Running

```bash
# Activate venv first
source apps/service/venv/bin/activate

# Run all tests
python -m pytest test

# Run a specific file
python -m pytest test/lib/cv/tools/test_orchestrator.py

# Run with verbose output
python -m pytest test -v

# Run with coverage
python -m pytest test --cov=app
```

---

## What to test — by feature

| Feature area | Unit test | E2E test |
| --- | --- | --- |
| CV scoring logic | Score calculations, section weights | Upload PDF → see results |
| Auth flows | Token creation, password hashing | Login → redirect → dashboard |
| Credit system | Transaction math, billing windows | Usage page shows correct balance |
| Simulation scenes | Scene data validation | Navigate scene → submit answer |
| Admin org management | Invite token generation | Create org → invite user |
| Speech analysis | Feature extraction, fusion logic | Record → analyze → view results |

---

## CI integration

CI runs in two modes:

- **Pull requests** use split checks for faster feedback and clearer failures:
  - `Detect changed paths`
  - `Lint` — `pnpm lint`
  - `Type check` — `pnpm check-types`
  - `Build` — `pnpm build`
  - `Unit tests` — `pnpm test:unit`
  - `Integration tests` — `pnpm test:integration` only when backend paths changed (`apps/service`, `apps/auth`, `packages/db`, `packages/test-utils`, or `prisma/**`)
- **Web-only pull requests** (changes only under `apps/web/**`) use scoped commands instead of full monorepo checks:
  - `pnpm exec turbo run lint --filter=web`
  - `pnpm exec turbo run check-types --filter=web`
  - `pnpm exec turbo run build --filter=web`
  - `pnpm exec turbo run test:unit --filter=web`
- **Pushes to `staging` / `main`** use one combined CI job to avoid repeating checkout, install, and setup work across multiple jobs.

E2E tests are currently disabled in CI and are expected to run locally when needed.

All required checks must pass before merging.
