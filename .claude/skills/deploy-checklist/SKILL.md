---
name: deploy-checklist
description: Pre-merge deploy readiness check for staging — validates builds, migrations, env vars, instrumentation, and per-service runtime concerns before shipping.
argument-hint: "[--target staging|production] [--skip build|tests|...]"
---

# Deploy Checklist

Follow the instructions in [deploy-checklist.md](../../../.github/prompts/deploy-checklist.md) to run a pre-merge readiness audit.

The user may pass arguments. `$ARGUMENTS` contains the full string. Supported:

- `--target staging` (default) | `--target production`
- `--skip build` / `--skip tests` / `--skip migrations` / `--skip env` — skip a category when the user already verified it manually.

Default base branch is `staging`. Run only applicable checks per the shared instructions, and stop on the first hard failure rather than batching the errors.

Also read:

- [CONTRIBUTING.md](../../../CONTRIBUTING.md) for branch naming and conventions.
- [INSTRUCTIONS.md](../../../INSTRUCTIONS.md) for service layout and infisical paths.
