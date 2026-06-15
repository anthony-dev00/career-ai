# Agents

AI agents organized around active product workflows, with work simulation content generation as the primary registered agent pipeline.

---

## Agent Summary

| Agent | Category | Model | Purpose |
|-------|----------|-------|---------|
| `workSimulationPlannerAgent` | Work Simulation | Extended thinking model | Plans multi-task learning sequences |
| `workSimulationDescriptionSceneAgent` | Work Simulation | GPT-4o | Generates Markdoc textbook pages |
| `workSimulationChoiceSceneAgent` | Work Simulation | GPT-4o | Generates recall quiz scenes |
| `workSimulationClassifySceneAgent` | Work Simulation | GPT-4o | Generates sorting/classification exercises |
| `workSimulationInteractionSceneAgent` | Work Simulation | GPT-4o | Generates AI conversation partner scenes |

---

## Work Simulation Agents

These five agents form a generation pipeline that creates multi-scene work simulation exercises.

### Planner Agent

**workSimulationPlannerAgent**
Uses an extended thinking model to plan comprehensive multi-task learning sequences. Given a job role and cluster, it produces a structured task plan that downstream agents execute.

- **Input**: Role context, cluster information, skill requirements
- **Output**: Ordered list of tasks with scene specifications

### Scene Generation Agents

The remaining four agents each generate one scene type. They receive task context from the planner and produce structured content.

**workSimulationDescriptionSceneAgent**
Generates Markdoc-formatted textbook pages that introduce concepts and procedures for a task.

- **Output**: Markdoc document with custom tags (`role_snapshot`, `callout`, `day_flow`, etc.)

**workSimulationChoiceSceneAgent**
Creates multi-choice recall quiz scenes that test comprehension of the description content.

- **Output**: Question, answer options, correct answer, and explanation

**workSimulationClassifySceneAgent**
Produces sorting and classification exercises where users drag items into correct categories.

- **Output**: Category bins, items to sort, correct mappings

**workSimulationInteractionSceneAgent**
Generates AI conversation partner scenes where users practice workplace dialogue via voice.

- **Output**: Persona definition, conversation scenario, evaluation rubric

---

## Agent Configuration

### Memory

All agents use Postgres-backed memory via `@mastra/pg` PostgresStore. This stores:

- Conversation history per session
- Session metadata
- Agent state between workflow steps

The memory database is separate from the main application database (configured via `AI_DATABASE_URL`).

### Model Defaults

- Work simulation agents: GPT-4o for scene generation
- Planner agent: Extended thinking model for complex reasoning

Model selections can be overridden via environment variables.

---

## Invocation Pattern

Agents are **never called directly via API**. They are invoked through workflow steps:

```
Web App → POST /api/workflows/:id/start-async → Inngest event → Workflow step → Agent call
```

Each workflow step that calls an agent is a durable Inngest function, meaning it retries on failure and checkpoints on success.

---

## Related Documentation

- [Workflows](./Workflows.md) -- How agents are orchestrated in pipelines
- [Tools and Integrations](./Tools%20and%20integrations.md) -- Tools available to agents
- [AI App Overview](./README.md) -- App-level architecture
