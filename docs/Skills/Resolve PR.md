# Resolve PR

Resolve unresolved review threads on a pull request interactively — apply fixes, commit, and mark resolved.

---

## Syntax

```
/resolve-pr [pr-number]
```

- **`[pr-number]`** — Optional. The PR number from the pull request URL (e.g., `162` from `https://github.com/Thorne-Consulting/ThorneAI/pull/162`). If omitted, the skill detects the PR from the current branch and prompts if none is found.

---

## Examples

```bash
# Basic — auto-detects PR from current branch
/resolve-pr

# With explicit PR number (from the PR URL)
/resolve-pr 162
```

---

## Tool-specific invocation

```bash
# Claude Code
/resolve-pr 162

# Copilot Chat
/resolve-pr 162

# Codex
$resolve-pr 162
```
