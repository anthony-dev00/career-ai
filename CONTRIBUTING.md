# Contributing to ThorneAI

## Branch Naming

```
<name>/<type>/<short-description>
<name>/THO-<number>/<short-description>
```

**Types**: `feat`, `fix`, `refactor`, `docs`, `test`, `chore`

Examples:

- `alex/feat/pathway-recommendations`
- `sam/fix/speech-session-timeout`
- `sirshak/refactor/cv-scoring-pipeline`
- `neil/THO-23/add-pr-template`

## Development Workflow

1. **Create a branch** from `staging`
2. **Make small, focused commits** -- one concern per commit
3. **Push and open a PR** when ready for review (draft PRs welcome for early feedback)
4. **Address review feedback** with new commits (don't force-push during review)
5. **Squash-merge** into `main` once approved

### Commit Messages

Use conventional-style messages. Lead with a verb, keep the first line under 72 characters.

```
feat: add career pathway recommendation engine
fix: prevent duplicate speech sessions on rapid clicks
refactor: extract simulation scoring into shared module
docs: update design system with new card variants
test: add unit tests for coherency signal derivation
chore: bump mastra to 1.3.5
```

## Pull Requests

### Before Opening a PR

- [ ] Code compiles: `pnpm lint` passes
- [ ] Tests pass: `pnpm test:unit`
- [ ] Build pass: `turbo run build` passes
- [ ] New UI follows [design system](./docs/design-system.md) -- semantic tokens, no raw hex, lucide-react icons
- [ ] `.env.example` updated if you added new environment variables
- [ ] No secrets, API keys, or `.env` files in the diff

### PR Format

**Title**: Short, imperative (`Add pathway scoring` not `Added pathway scoring stuff`)

**Description**: Include what changed, why, and how to test it. Screenshots for UI changes.

### Code Review

- Every PR needs at least **one approval** before merging
- Reviewers: focus on correctness, clarity, and design system compliance
- Use "Request changes" for blocking issues, "Comment" for suggestions
- Aim to review within **3 business day** since we are a small team currently.

## Code Standards

### TypeScript / Frontend (`apps/web`)

- **Strict TypeScript** -- no `any`, no unused variables
- **Semantic tokens** -- use `text-primary`, `bg-secondary/30`, never raw hex in components
- **Charts** -- recharts with dynamic imports; `Cell` fill uses hex via helper functions
- **State** -- zustand for global, jotai for atoms, @tanstack/react-query for server state

### Python / Backend (`apps/service`)

- **Type hints** on all function signatures
- **Pydantic** for request/response validation
- **Async** -- use `async def` for route handlers
- **Logging** -- use the structured logger, not `print()`

### Environment Variables

- Every new env var **must** be added to the relevant `.env.example` with a comment
- Never hardcode secrets or API keys
- Use `NEXT_PUBLIC_` prefix only for values safe to expose to the browser

### Design System

All UI work must follow [`docs/design-system.md`](./docs/design-system.md). Key rules:

- WCAG AAA accessibility target
- Atkinson Hyperlegible as default font
- Progressive disclosure -- show what matters now
- No generic SaaS aesthetics -- warm, purposeful, human

## Testing

### Unit Tests (Vitest)

```bash
pnpm test:unit                    # run all
pnpm --filter web run test:unit   # web only
```

### E2E Tests (Playwright)

```bash
pnpm test:e2e
```

Write tests for:

- Business logic and data transformations
- API route handlers
- Complex component interactions
- Regression cases for bugs

## Database Changes

1. Edit the schema in `packages/db/prisma/schema.prisma`
2. Run `pnpm db:migrate` to create a migration
3. Run `pnpm sync-db` to sync Prisma schema to SQLAlchemy models (for `apps/service`)
4. Include the migration file in your PR

## Getting Help

- **Codebase questions** -- check [AGENTS.md](./AGENTS.md) first, then ask in the team channel
- **Design questions** -- refer to [docs/design-system.md](./docs/design-system.md)
- **Stuck on setup** -- check each app's README, then ask for help. Document the fix if the README was missing something.
