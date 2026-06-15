# Create Pull Request — ThorneAI Workflow

## Overview

Create a pull request targeting `staging` with the project's PR template fully populated. Validate applicable checks before opening the PR.

## Prerequisites

Before starting, verify the environment:

1. **Uncommitted changes**: Run `git status`. If there are uncommitted changes, stop and ask the user whether to commit or stash them before proceeding.
2. **`staging` branch availability**: Run `git rev-parse --verify staging 2>/dev/null`. If it fails, run `git fetch origin staging:staging` to create a local tracking branch.
3. **`gh` CLI authentication**: Run `gh auth status`. If not authenticated, stop and instruct the user to run `gh auth login`.
4. **Current branch is not `staging` or `main`**: Confirm with `git rev-parse --abbrev-ref HEAD`. If on `staging` or `main`, stop and ask the user to switch to a feature branch.
5. **Commits exist**: Run `git log staging..HEAD --oneline`. If empty, stop — there are no changes to open a PR for.
6. **No existing PR**: Run `gh pr list --head $(git rev-parse --abbrev-ref HEAD) --base staging --json url --jq '.[0].url'`. If a URL is returned, output it and stop — do NOT create a duplicate or update the existing PR.
7. **Branch is not behind staging**: Run `git fetch origin staging` then `git log HEAD..origin/staging --oneline`. If there are commits, run `git rebase origin/staging`. If the rebase encounters conflicts, stop and report the conflicting files — do NOT continue.

## Step 0: Parse Arguments

The user may pass arguments via `$ARGUMENTS` (a single string). Parse it using shell-style, quote-aware tokenization (preserving quoted strings as single tokens) and classify each token:

1. **`--draft`**: Set DRAFT_MODE to true.
2. **`--title "..."`**: Use the quoted value as the PR title override.
3. **`--context "..."`**: Use the quoted value as the context description override.
4. **`THO-\d+`** (case-insensitive): Use as the ticket ID.
5. **Bare integer** (`^\d+$`): Normalize to `THO-<number>`.
6. **Unknown tokens**: Ignore silently.

If no ticket was found in arguments, fall through to Step 1.

> **Cross-tool compatibility:** Claude Code and Codex both provide `$ARGUMENTS` as a full string. Copilot Chat does not support arguments — extract the ticket, title, context, and draft intent from the user's message instead.

## Step 1: Extract Ticket Number

Extract the Linear ticket ID (`THO-<number>`) using this priority:

1. **From Step 0**: If arguments already yielded a ticket, use it.
2. **From branch name**: Run `git rev-parse --abbrev-ref HEAD` and match against the regex `THO-(\d+)`.
3. **Ask the user**: If neither source yields a ticket, prompt: "No ticket found. Enter a ticket number (e.g., THO-42 or 42), or type 'none' to skip."
4. **No ticket**: If the user confirms there is no associated ticket, use `N/A — no associated ticket` in the Ticket section instead of a URL.

Set `<TICKET_SECTION>`:

- **If a valid `<TICKET_ID>` was found**: `https://linear.app/thorneai/issue/<TICKET_ID>`
- **If no ticket**: `N/A — no associated ticket`

## Step 2: Analyze Changes

Run these commands to understand what the PR contains:

```bash
git log staging..HEAD --oneline
git diff staging --name-only
git diff staging --stat
```

From this analysis:

- If `--context` was provided in Step 0, use that. Otherwise, write a concise 2-4 sentence description of **what** changed and **why**, suitable for the "Context" section.
- If `--title` was provided in Step 0, use that. Otherwise, generate a short PR title (under 72 characters) using the conventional commit prefix (`feat:`, `fix:`, `refactor:`, `chore:`, `docs:`, `test:`). Examples: "feat: add pathway scoring engine", "fix: resolve speech session timeout on reconnect".

## Step 3: Determine Affected Areas

Categorize changed files by examining `git diff staging --name-only`:

| Path prefix | Area |
|-------------|------|
| `apps/web/` | web (frontend) |
| `apps/service/` | service (Python backend) |
| `apps/ai/` | ai (Mastra agents) |
| `apps/print/` | print (PDF service) |
| `packages/*` | shared packages |

## Step 4: Run Applicable Checks

Run each check **only if its condition is met**. If a check fails, stop and report the failure — do NOT create the PR.

**Run applicable checks concurrently where possible.** Lint, unit tests, secrets check, and design system review can all run in parallel.

**User feedback:** Before running checks, output which checks will run and which are being skipped. After each check completes, output a concise one-line status (e.g., "pnpm lint passed", "pnpm lint skipped"). Keep feedback brief to avoid overwhelming the user.

### 4a. Lint — `pnpm lint`

**Run if**: files in `apps/` or `packages/` changed (any workspace with lint/check-types scripts).
**Skip if**: only migration files (`packages/db/prisma/migrations/`), data files (`data/`), or config-only files changed.

### 4b. ~~Build~~ — skipped

Build is verified by the CI workflow after the PR is opened. Do not run `pnpm build` locally.

### 4c. Unit Tests — `pnpm run test:unit`

**Run if**: files in `apps/web/` changed. The root `test:unit` script filters to web only.

### 4d. E2E Tests — `pnpm run test:e2e`

**Run if**: files in `apps/web/src/app/` or `apps/web/src/components/` changed (UI pages or components were modified).

### 4e. Design System Compliance

**Run if**: `*.tsx` files in `apps/web/src/components/` or `apps/web/src/app/` changed.

**What to check** (AI review, not a script):

- New/modified UI uses semantic Tailwind tokens (e.g., `text-primary`, `bg-secondary/30`), not raw hex values.
- Spacing follows conventions from `docs/Rules/Design System.md`.
- WCAG AA contrast is met.

Grep for violations: `git diff staging -- '*.tsx' | grep -E '#[0-9a-fA-F]{3,8}'` — flag any raw hex colors.

### 4f. Secrets Check

**Run if**: always.

Scan the diff for exposed secrets, excluding documentation, comments, imports, and type definitions:

```bash
git diff staging -- ':!*.md' ':!*.example' \
  | grep -E '^\+' \
  | grep -v '^\+\+\+' \
  | grep -v '^\+\s*//' \
  | grep -v '^\+\s*#' \
  | grep -Ev '^\+\s*(import |from |export |type |interface )' \
  | grep -iE '(api[_-]?key|secret|password|credential|private[_-]?key)\s*[:=]' \
  | grep -v 'process\.env\.' \
  | grep -v 'env\(\s*["\x27]'
```

If suspicious matches appear, flag them and ask the user to confirm before proceeding.

## Step 5: Push Branch

```bash
git push -u origin HEAD
```

## Step 6: Create the PR

**Assignee:** Get the current GitHub username via `gh api user --jq '.login'` and assign the PR to them with `--assignee`.

**Labels:** Determine applicable labels from the branch type (the segment after `name/` in the branch name):

| Branch type | Label |
|-------------|-------|
| `feat` | `enhancement` |
| `fix` | `bug` |
| `docs` | `documentation` |
| `style` | `style` |
| `refactor`, `chore`, `test` | no label |

If only documentation files (`.md`, `docs/`) changed regardless of branch type, also add `documentation`.

Use `gh pr create` with the filled template. If DRAFT_MODE is true (from Step 0), add `--draft` to the command:

```bash
gh pr create \
  --base staging \
  [--draft] \
  --assignee "<GITHUB_USERNAME>" \
  [--label "<LABEL>"] \
  --title "<PR_TITLE>" \
  --body "$(cat <<'PREOF'
## 🎫 Ticket

<TICKET_SECTION>

## 📝 Context

<CONTEXT_DESCRIPTION>

## ✅ Checklist

- [<LINT_STATUS>] `pnpm lint` passes with no errors
- [ ] `pnpm build` completes successfully _(pending CI — check once the PR workflow passes)_
- [<UNIT_STATUS>] `pnpm run test:unit` — all unit tests pass
- [<E2E_STATUS>] `pnpm run test:e2e` — all end-to-end tests pass
- [<DESIGN_STATUS>] New UI uses semantic color tokens, follows spacing conventions, and meets WCAG AA contrast — see [Design System.md](../docs/Rules/Design%20System.md)
- [<SECRETS_STATUS>] No personal API keys, secrets, or credentials are exposed
PREOF
)"
```

**Checklist rules**:

- `[x]` — check was run and passed.
- `[x]` — check was not applicable (trivially passes). Append "(N/A — no web files changed)" or similar.
- `[ ]` — check failed. **Do not create the PR.** Stop and report the failure.
- `[ ]` on the build item only — intentionally left unchecked. Build is verified by CI post-PR; the dev checks it manually once the workflow passes.

**Error handling**: If `gh pr create` exits with a non-zero status, report the full error output and ask the user whether they would like to retry.

By default, create the PR as ready for review. If the user passed `--draft`, create it as a draft instead.

After creation, output the PR URL.
