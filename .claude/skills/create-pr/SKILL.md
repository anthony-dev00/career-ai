---
name: create-pr
description: Create a PR targeting staging with validated checklist and filled template.
argument-hint: "[ticket] [--draft] [--title \"...\"] [--context \"...\"]"
---

# Create PR

Follow the instructions in [create-pr.md](../../../.github/prompts/create-pr.md) to create a pull request.

The user may pass arguments. `$ARGUMENTS` contains the full string. Supported: `THO-42`, `42`, `--draft`, `--title "..."`, `--context "..."`, or combinations.

Also read:

- [PULL_REQUEST_TEMPLATE.md](../../../.github/PULL_REQUEST_TEMPLATE.md) for the exact template format.
- [CONTRIBUTING.md](../../../CONTRIBUTING.md) for branch naming and PR conventions.

The base branch is always `staging`. Run only applicable checks per the shared instructions.
