# Create PR

Opens a pull request against `staging` with checks validated and the PR template filled.

---

## Syntax

```
/create-pr [ticket] [options]
```

- **`[ticket]`** — Optional. The Linear ticket ID in `THO-42` or bare `42` format. If omitted, the skill checks the branch name for a `THO-` match and prompts if none is found.
- **`[options]`** — Optional flags that modify behavior.

### Options

| Option | Description |
| --- | --- |
| `--draft` | Create as draft PR instead of ready for review |
| `--title "..."` | Override the auto-generated PR title |
| `--context "..."` | Override the auto-generated context description |

---

## Examples

```bash
# Basic — auto-detects ticket from branch name
/create-pr

# With ticket
/create-pr THO-42

# Bare number (normalized to THO-42)
/create-pr 42

# Draft PR
/create-pr --draft

# With ticket and draft
/create-pr THO-42 --draft

# Full override
/create-pr THO-42 --draft --title "feat: add scoring" --context "Adds the CV scoring pipeline."
```

---

## Tool-specific invocation

```bash
# Claude Code
/create-pr THO-42

# Copilot Chat
/create-pr THO-42

# Codex
$create-pr THO-42
```
