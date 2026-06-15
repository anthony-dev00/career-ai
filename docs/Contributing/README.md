# Contributing

Day-to-day development workflow and conventions.

> **Quick reference:** The root [CONTRIBUTING.md](../../CONTRIBUTING.md) covers branch naming, commit messages, PR checklist, and code standards. This directory expands on those topics with deeper guidance.

---

## Workflow overview

```mermaid
graph LR
    A["Create branch"] --> B["Write code"]
    B --> C["Write/update tests"]
    C --> D["Run checks"]
    D --> E["Open PR"]
    E --> F["Code review"]
    F --> G["Squash-merge"]

    D -. "lint fails" .-> B
    D -. "tests fail" .-> C
    F -. "changes requested" .-> B
```

---

## Branch naming

```
<your-name>/<type>/<short-description>
<your-name>/THO-<number>/<short-description>
```

| Type | When to use |
| --- | --- |
| `feat` | New feature or capability |
| `fix` | Bug fix |
| `refactor` | Code restructuring (no behavior change) |
| `docs` | Documentation only |
| `test` | Adding or updating tests |
| `chore` | Dependencies, config, CI, tooling |

Examples: `alex/feat/pathway-recommendations`, `sam/fix/speech-session-timeout`, `sirshak/THO-42/cv-export-pdf`

---

## Commit messages

Conventional-style, imperative, under 72 characters:

```
feat: add career pathway recommendation engine
fix: prevent duplicate speech sessions on rapid clicks
refactor: extract simulation scoring into shared module
```

---

## Pull requests

### Before opening

```bash
pnpm lint          # ESLint passes
pnpm test:unit     # Unit tests pass
pnpm build         # Full build succeeds
```

Also verify:
- New UI follows the [Design System](../Rules/Design%20System.md) — semantic tokens, no raw hex, lucide-react icons
- `.env.example` updated if you added new environment variables
- No secrets, API keys, or `.env` files in the diff
- Migration file included if schema changed (`pnpm db:migrate` + `pnpm sync-db`)

### PR format

Use the [PR template](../../.github/PULL_REQUEST_TEMPLATE.md). Key points:

- **Title:** Short, imperative (`Add pathway scoring` not `Added pathway scoring stuff`)
- **Link the Linear ticket** (THO-##)
- **Describe:** What changed, why, and how to test
- **Screenshots** for any UI changes

### Code review

- Every PR needs **one approval** before merging
- Reviewers focus on: correctness, clarity, design system compliance
- Use **Request Changes** for blocking issues, **Comment** for suggestions
- Aim to review within **3 business days**
- After approval: **squash-merge** into `main`

---

## Pre-commit hooks

The repo uses [Husky](https://typicode.github.io/husky/) for Git hooks:

| Hook | What it does |
| --- | --- |
| `pre-push` | Validates branch name matches the naming convention |

A GitHub Actions workflow (`branch-name-check.yml`) also validates branch names on every PR to `main`.

---

## Environment variable rules

1. Every new env var **must** be added to the relevant `.env.example` with a comment
2. Never hardcode secrets or API keys
3. Use `NEXT_PUBLIC_` prefix **only** for values safe to expose to the browser
4. Paid service keys (OpenAI, Pinecone, ElevenLabs, R2, Resend) — ask Sirshak, don't create personal accounts

---

## Database change workflow

```mermaid
graph LR
    A["Edit schema.prisma"] --> B["pnpm db:migrate"]
    B --> C["pnpm db:generate"]
    C --> D["pnpm sync-db"]
    D --> E["Test both apps"]
    E --> F["Include migration in PR"]
```

1. Edit `packages/db/prisma/schema.prisma`
2. `pnpm db:migrate` — creates migration file
3. `pnpm db:generate` — regenerates TypeScript client
4. `pnpm sync-db` — syncs to SQLAlchemy models for Python service
5. Test both `apps/web` and `apps/service`
6. Include the migration file in your PR

See [Database operations](../Guides/Database%20operations.md) for more details.

---

## In this section

- [Code patterns](./Code%20patterns.md) — Where to put new code, file structure, naming conventions
- [Testing](./Testing.md) — How to write and run unit, E2E, and Python tests
