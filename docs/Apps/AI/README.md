# AI App

AI orchestration layer powering all intelligent features in ThorneAI: agents, workflows, vector search, and durable task execution.

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Framework | [Mastra](https://mastra.ai) |
| Runtime | Node.js |
| Durable Execution | Inngest via `@mastra/inngest` |
| Storage | PostgresStore via `@mastra/pg` |
| LLM Provider | OpenAI via `@ai-sdk/openai` |
| Dev Server | Port 4111 |

Start the dev server:

```bash
pnpm --filter ai run dev:ai
```

This launches the Mastra dev server on `http://localhost:4111`.

---

## How Mastra Works

Mastra is a TypeScript AI framework that composes four primitives:

1. **Agents** -- LLM-powered personas with system prompts, tools, and memory
2. **Workflows** -- Multi-step pipelines that chain agent calls, data transforms, and side effects
3. **Tools** -- Functions agents can call (search, validate, fetch context)
4. **Memory** -- Postgres-backed conversation history and session state

All agents and workflows are registered with Inngest at startup, turning them into durable serverless functions with automatic retries, delays, and step-level checkpointing.

---

## API Routes

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/inngest` | Inngest webhook handler. Receives events and dispatches workflow steps. |
| POST | `/api/workflows/:workflowId/start-async` | Triggers a workflow by ID. Returns immediately; execution happens via Inngest. |

The web app calls `start-async` to kick off workflows, then listens for streaming events (SSE or polling) to track progress.

---

## Database

The AI app uses a **separate** Postgres database (`thorneai-ai-sessions`) for agent memory and session state. This is distinct from the main application database. The connection is configured via the `AI_DATABASE_URL` environment variable and managed through `@mastra/pg` PostgresStore.

---

## Mastra Configuration

The Mastra instance registers active product agents and workflows for work simulations, curriculum generation, CV analysis, and speech coaching.

Server configuration:

- Host: `0.0.0.0` (accepts connections from any interface)
- Bundler: transpiles `@thorneai/db` for compatibility

---

## Directory Structure

```
apps/ai/src/
  mastra/           # Mastra configuration, agents, workflows, tools
  lib/              # Shared utilities and integration clients
```

---

## Further Reading

- [Agents](./Agents.md) -- Registered agents with models, categories, and invocation patterns
- [Workflows](./Workflows.md) -- Pipeline diagrams and streaming event reference
- [Tools and Integrations](./Tools%20and%20integrations.md) -- Agent tools and external service connections

---

## Related Documentation

- [Apps Overview](../README.md) -- All apps in the monorepo
- [System Architecture](../../Architecture/README.md) -- How apps communicate
- [Features](../../Features/) -- End-to-end feature documentation
