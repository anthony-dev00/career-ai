# Create Ticket

Creates a Linear ticket (bug, feature, or improvement) with proper labels, priority, assignee, cycle, and project assignment.

---

## Syntax

```
/create-ticket [options]
```

All options are optional. If omitted, the skill infers values from conversation context and applies sensible defaults.

### Options

| Option | Description |
| --- | --- |
| `--title "..."` | Override the auto-generated title |
| `--type bug\|feature\|improvement` | Override the ticket type classification |
| `--status <value>` | Set initial status (default: `Todo`) |
| `--priority urgent\|high\|normal\|low` | Override inferred priority |
| `--assignee <displayName>` | Override assignee (default: current user) |
| `--points 1\|2\|4\|8\|16` | Override estimate (features only) |
| `--cycle <current\|number>` | Override cycle (default: current cycle) |
| `--labels "<l1>,<l2>"` | Override labels (comma-separated) |
| `--project <name>` | Override project (default: `ThorneAI`) |

### Accepted values

**Status:** `Backlog`, `Todo`, `Planned`, `In Progress`, `Review & Test`, `Done`, `Canceled`, `Duplicate`

**Assignees:** `neiljustin.mallari`, `carla.abanador26`, `ivendioneda`, `japhetcunanan12`, `mangilitchristian06`, `jamil`, `boharasirshak101`

**Labels:** `Bug`, `Feature`, `Improvement`, `Frontend`, `Backend`, `Database`, `DevOPs`, `Deployment`, `Test`, `Docs`, `Legal`, `Utility`, `Scripting`, `Platform Tools`

**Projects:** `ThorneAI`, `Platform Tool Ecosystem`

---

## Defaults

| Field | Default |
| --- | --- |
| Assignee | Current user |
| Cycle | Current cycle |
| Project | ThorneAI |
| Status | Todo |
| Estimate | Inferred from scope (features only) |

---

## Examples

```bash
# Basic — infers everything from conversation
/create-ticket

# Bug with title
/create-ticket --title "Sign in broken on mobile"

# Feature with estimate and project
/create-ticket --type feature --points 4 --project "ThorneAI"

# Full override
/create-ticket --title "Export CV as PDF" --type feature --priority high --points 8 --assignee neiljustin.mallari --labels "Feature,Frontend,Backend"
```

---

## Conventions

- **Title** describes the symptom, need, or user-facing problem — not the solution or cause.
  - ✅ "Sign in broken in production"
  - ❌ "Fix mismatched INTERNAL_API_KEY"
- **Description** uses the **Context** / **Fix** template. Fix section is omitted if not yet known.
- Labels always include one type label (`Bug`, `Feature`, or `Improvement`) plus applicable area labels.
- Estimates are only set for `feature` tickets.

---

## Tool-specific invocation

```bash
# Claude Code
/create-ticket --type bug --title "Dashboard fails to load"

# Copilot Chat
/create-ticket --type feature --points 4

# Codex
$create-ticket --title "Password reset email not sending"
```
