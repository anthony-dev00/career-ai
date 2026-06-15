# AGENTS.md — ThorneAI

Read and follow [INSTRUCTIONS.md](./INSTRUCTIONS.md) for full project context, structure, and conventions.

Also read [CONTRIBUTING.md](./CONTRIBUTING.md) for branch naming, commit messages, PR format, and code standards.

## Skills

### Create PR

To create a pull request, follow the workflow in [.github/prompts/create-pr.md](./.github/prompts/create-pr.md). This runs applicable checks, fills the PR template, and opens a PR targeting `staging`.

### Resolve PR

To resolve review feedback on a pull request, follow the workflow in [.github/prompts/resolve-pr.md](./.github/prompts/resolve-pr.md). This fetches unresolved review threads, presents them for interactive resolution, applies fixes with atomic commits, and resolves threads via the GitHub API.

## Testing — Required

Tests are **required** for every code change. Do not commit a feature, bugfix, or refactor without tests that exercise the new behavior. PRs without test coverage for new logic will be rejected.

### What "covered" means

For any change, you must add tests at the appropriate level(s). Use this triage:

- **Unit tests** — pure functions, route handlers with mocked I/O, React components in isolation, schema validation, RBAC checks, helpers. These are the default — fast, hermetic, no DB, no network.
- **Integration tests** — anything that touches the database, plugin wiring, multi-step flows across modules, Prisma transactions, or service boundaries between apps. Use the real test database (`migrateTestDatabase()` on port 5433).
- **E2E tests** — user-visible flows that span multiple pages or require the real browser (signin, SSO discovery → redirect, password reset round-trip, invite acceptance, dashboard navigation). Playwright, against the local dev server.

If a change touches multiple layers (e.g. a new API route + a UI that consumes it), add tests at every layer it touches — don't lean on one layer to cover all the others.

### Where tests live

Mirror the existing structure. **Always check the relevant `test/` directory for an existing pattern before inventing one.**

- `apps/web/test/unit/**` — Next.js route handlers (mocked Prisma), React components (jsdom + Testing Library), lib helpers. Vertical-specific subtrees: `dashboard/unit/`, `admin/unit/`, `curriculum/unit/`, `public/unit/`, etc.
- `apps/web/test/**/e2e/**/*.spec.ts` — Playwright specs. `playwright.config.ts` discovers them by glob.
- `apps/auth/test/unit/**` — pure helpers, plugin internals with mocked deps.
- `apps/auth/test/integration/**` — Fastify `app.inject()` tests against the real test DB.
- `apps/auth/test/e2e/**` — full-stack flows.
- `apps/auth/test/helpers/**` — shared test fixtures and DB setup utilities.

### Conventions to follow

- **Vitest** is the runner everywhere. Use `describe` / `it` / `expect`. Mock with `vi.mock` (hoisted before handler import).
- **Mocking pattern for Next.js route handlers:** mock `@/lib/prisma`, `@/lib/auth/*`, `@/lib/server/api-errors`, `@/lib/logger` at the top of the file, then `await import(...)` the route. See `test/unit/api/auth/forget-password.test.ts` for the canonical example.
- **Integration tests** must reset the DB cleanly per-suite via `migrateTestDatabase()` and use deterministic fixture seeds — do not depend on previous test state.
- **Component tests** use `// @vitest-environment jsdom` at the top, `@testing-library/react` for rendering, and `userEvent` for interactions. Wrap `setInterval`/timer assertions in `vi.useFakeTimers()` + `act(() => vi.advanceTimersByTime(...))`.
- **One test, one behavior.** Long test bodies that assert five different things should be split.
- **Cover the failure modes you wrote code to handle:** rate limit hits, validation errors, 4xx/5xx upstreams, missing env, race conditions, transaction rollbacks, RBAC denials, SSO-only blocks, audit-log emission. If a branch exists, a test must exercise it.
- **Do not skip tests to make CI green.** If a test is genuinely blocked by something out of scope (e.g. Prisma tx-proxy can't be spied on), use `it.skip` *with a comment* explaining why and a follow-up issue.

### Running tests

```bash
pnpm test:unit          # all unit tests across the monorepo
pnpm test:integration   # integration tests (auth app, requires test DB on port 5433)
pnpm test:e2e           # Playwright e2e (requires local dev server + DB)
```

Run the appropriate suite locally before opening a PR. CI runs all three.
