# Skills

AI-assisted automation skills available across Claude Code, GitHub Copilot Chat, and OpenAI Codex.

---

> **Note:** Skills are prompt-driven workflows that run inside your AI coding assistant. They automate repetitive tasks using the project's conventions and tooling.

## Available skills

| Skill | Description | Invocation |
| --- | --- | --- |
| [Create PR](./Create%20PR.md) | Create a pull request targeting `staging` with validated checks and filled template | `/create-pr [ticket] [--draft] [--title "..."] [--context "..."]` |
| [Resolve PR](./Resolve%20PR.md) | Resolve unresolved PR review threads interactively — apply fixes, commit, and mark resolved | `/resolve-pr [pr-number]` |

## How skills work

Each skill has a shared instruction file in `.github/prompts/` that defines the full workflow. Thin wrapper files adapt the skill for each tool:

| Tool | Wrapper location | Invoke with |
| --- | --- | --- |
| Claude Code | `.claude/skills/<name>/SKILL.md` | `/skill-name` |
| Copilot Chat | `.github/prompts/<name>.prompt.md` | `/skill-name` |
| Codex | `.agents/skills/<name>/SKILL.md` | `$skill-name` |

Changes to skill behavior should go in the shared instruction file. Wrappers should stay minimal.

