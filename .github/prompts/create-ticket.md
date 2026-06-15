# Create Linear Ticket — ThorneAI Workflow

## Overview

Create a Linear ticket (bug, feature, or improvement) from conversation context. Defaults: assign to current user, current cycle, ThorneAI project. All defaults overridable via arguments.

## Step 0: Parse Arguments

Parse `$ARGUMENTS` (shell-style, quote-aware tokenization):

| Argument | Description |
|----------|-------------|
| `--title "..."` | Title override |
| `--type bug\|feature\|improvement` | Type override |
| `--status <value>` | Status override (see accepted values below) |
| `--priority urgent\|high\|normal\|low` | Priority override |
| `--assignee <displayName\|email>` | Assignee override |
| `--points <1\|2\|4\|8\|16>` | Estimate override |
| `--cycle <current\|number>` | Cycle override |
| `--labels "<label1>,<label2>"` | Labels override (comma-separated) |
| `--project <name>` | Project override |

Freeform tokens: use as additional context.

**Accepted values:**

- **Status:** `Backlog`, `Todo`, `Planned`, `In Progress`, `Review & Test`, `Done`, `Canceled`, `Duplicate`
- **Assignee display names:** `neiljustin.mallari`, `carla.abanador26`, `ivendioneda`, `japhetcunanan12`, `mangilitchristian06`, `jamil`, `boharasirshak101`
- **Labels:** `Bug`, `Feature`, `Improvement`, `Frontend`, `Backend`, `Database`, `DevOPs`, `Deployment`, `Test`, `Docs`, `Legal`, `Utility`, `Scripting`, `Platform Tools`
- **Projects:** `ThorneAI`, `Self Advocacy`, `Platform Tool Ecosystem`
- **Cycles:** `current` (Cycle 3, 2026-04-20 – 2026-05-04), or cycle number

## Step 1: Gather Context

Determine from conversation — ask only if critical info is missing.

**Title** — describe symptom/need, not the solution or cause. Concise.
- Bug: "Sign in broken in production"
- Feature: "Users can reset password via email"
- Improvement: "Login page slow on mobile"

**Type**: `bug`, `feature`, or `improvement`.

## Step 2: Labels

If `--labels` not provided, select all applicable. Always one type label + area labels:

| Condition | Label |
|-----------|-------|
| Bug | `Bug` |
| New feature | `Feature` |
| Improvement to existing behavior | `Improvement` |
| Web frontend affected | `Frontend` |
| Backend service affected | `Backend` |
| Database affected | `Database` |
| Infra / CI / deployment config affected | `DevOPs` |
| Production deployment specifically | `Deployment` |
| Test coverage affected | `Test` |
| Docs affected | `Docs` |

## Step 3: Priority

If `--priority` not provided:

| Condition | Priority |
|-----------|----------|
| Production broken / core flow blocked | Urgent (1) |
| Significant degradation, workaround exists | High (2) |
| Normal bug or planned feature | Normal (3) |
| Minor / low-priority improvement | Low (4) |

## Step 4: Estimate (features only)

If `--points` not provided, infer from scope:

| Scope | Points |
|-------|--------|
| Trivial, no design needed | 1 |
| Small, well-defined, 1 area | 2 |
| Medium, some unknowns, 2–3 areas | 4 |
| Large, multiple areas or significant design | 8 |
| Very large, significant unknowns | 16 |

## Step 5: Description

Use this template. Do not propose a fix — leave investigation to the developer. Omit **Likely causes** if nothing plausible to list. Omit **Reproduction** for features or non-reproducible work.

```markdown
## Context

<Symptom, scope, and why it matters. For bugs: error messages, affected environment. For features: user need and scope.>

## Likely causes

- <Hypothesis 1>
- <Hypothesis 2>

## Reproduction

1. <Step 1>
2. <Step 2>
3. Expected: <…>. Actual: <…>.
```

Keep sections brief — 2–5 sentences each. Never include a "Fix" or "Solution" section; the developer investigates.

## Step 6: Fetch Linear Metadata (concurrent)

Only fetch what's needed (skip if overridden by arguments):

- `list_teams` → ThorneAI team ID
- `list_users` → assignee ID (default: the user you are currently talking to)
- `list_cycles` with `type: "current"` → cycle ID
- `list_projects` → project ID (default: ThorneAI `da48e62b-13d6-4948-9e9e-aea1c682e0f8`)
- `list_issue_labels` → confirm label names if needed

## Step 7: Create Ticket

`save_issue` with:

- `team`: ThorneAI team ID
- `project`: from argument or default ThorneAI
- `title`: from Step 1
- `description`: from Step 5
- `assignee`: from argument or current user
- `cycle`: from argument or current cycle
- `labels`: from argument or Step 2
- `priority`: from argument or Step 3
- `estimate`: from argument or Step 4 (features only)
- `state`: from `--status` argument if provided

## Step 8: Output

Output ticket ID and URL.
