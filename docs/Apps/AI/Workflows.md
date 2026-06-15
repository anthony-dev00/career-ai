# Workflows

Mastra workflows orchestrate agent calls, data transforms, and side effects as durable Inngest functions.

---

## Workflow Summary

| Workflow | Trigger | Steps | Parallelism | Output |
|----------|---------|-------|-------------|--------|
| `work-simulation-generator-workflow` | User generates custom simulation | 7 sequential + foreach | 3 concurrent tasks | Complete simulation with scenes |
| `work-simulation-task` | Called per-task by generator | 4 scene generation steps | 3 scenes in parallel | Description + choice + classify + interaction scenes |
| `ready-made-work-simulation-generator-workflow` | Admin creates template | Parallel task generation | All tasks in parallel | Ready-made simulation template |

---

## work-simulation-generator-workflow

Generates a complete work simulation from scratch. This is the most complex workflow, combining sequential planning with parallel task generation.

### Pipeline

```mermaid
flowchart TD
    Start([User triggers generation]) --> Resolve[resolve-input]
    Resolve --> Bootstrap[bootstrap]
    Bootstrap --> Plan[plan — planner agent creates task plan]
    Plan --> Persist[persist-plan]
    Persist --> Prepare[prepare-task-inputs]
    Prepare --> ForEach["foreach workSimulationTaskWorkflow<br/>(concurrency: 3)"]
    ForEach --> Finalize[finalize — send completion email]

    subgraph streaming["Streaming Events"]
        SE1[status events]
        SE2[state snapshots]
        SE3[phase updates]
    end

    Resolve -.-> streaming
    Plan -.-> streaming
    ForEach -.-> streaming
    Finalize -.-> streaming
```

### Step Details

| Step | Description |
|------|-------------|
| `resolve-input` | Validates and normalizes user inputs (role, cluster, preferences) |
| `bootstrap` | Sets up simulation scaffold: metadata, storage, initial state |
| `plan` | Invokes `workSimulationPlannerAgent` (extended thinking model) to design a multi-task learning plan |
| `persist-plan` | Saves the task plan to the database |
| `prepare-task-inputs` | Transforms the plan into individual task inputs for the foreach step |
| `foreach` | Runs `work-simulation-task` workflow for each task, up to 3 concurrently |
| `finalize` | Assembles results, computes metadata, sends completion email via Resend, then bills `work_simulation` at completion |

### Work Simulation Billing Semantics

- Billing occurs in post-completion side effects for generated simulations.
- The same shared helper (`apps/ai/src/mastra/lib/credits/billing.ts`) applies pooled vs individual routing.
- Completion billing uses `allowWhenOverdrawn=true` so successful generated simulations are always recorded as consumed, even when the account is already negative.
- Billing failures are logged with structured error payloads (name/message/stack/code) plus `sessionId` to improve run diagnostics.

### Streaming

The workflow emits real-time events that the web app listens for:

- **Status events**: Current step name and progress percentage
- **State snapshots**: Full workflow state for UI updates
- **Phase updates**: High-level phase transitions (planning, generating, finalizing)

---

## work-simulation-task

Per-task sub-workflow called by the generator. Produces four scene types for a single task.

### Pipeline

```mermaid
flowchart TD
    Start([Task input]) --> Desc[generate-description-scene]
    Desc --> Par[Parallel generation]

    Par --> Choice[generate-choice-scene]
    Par --> Classify[generate-classify-scene]
    Par --> Interaction[generate-interaction-scene]

    Choice --> PersistAll[persist all 3 scenes]
    Classify --> PersistAll
    Interaction --> PersistAll

    PersistAll --> Aggregate[aggregate results]
```

### Step Details

| Step | Agent | Output |
|------|-------|--------|
| `generate-description-scene` | `workSimulationDescriptionSceneAgent` | Markdoc textbook page |
| `generate-choice-scene` | `workSimulationChoiceSceneAgent` | Multi-choice recall quiz |
| `generate-classify-scene` | `workSimulationClassifySceneAgent` | Sorting/classification exercise |
| `generate-interaction-scene` | `workSimulationInteractionSceneAgent` | AI conversation partner scene |

The description scene runs first because the choice, classify, and interaction scenes reference its content. The three downstream scenes then run in parallel.

---

## ready-made-work-simulation-generator-workflow

Admin-facing workflow for pre-generating simulation templates that users can select from a library.

### Pipeline

```mermaid
flowchart TD
    Start([Admin triggers creation]) --> Setup[Setup template metadata]
    Setup --> ParTasks[Generate all tasks in parallel]
    ParTasks --> Assemble[Assemble template]
    Assemble --> Persist[Persist to database]

    ParTasks -.-> Events[admin_ready_made_progress events]
```

### Details

- **Parallel task generation**: Unlike the user-facing workflow (concurrency 3), admin templates generate all tasks in parallel for speed.
- **Progress events**: Emits `admin_ready_made_progress` events so the admin UI can show generation status.
- **No email**: Completion does not send an email since this is an internal operation.

---

## Inngest Integration

All workflows are registered with Inngest at Mastra startup and become durable serverless functions.

### How It Works

1. The web app sends a POST to `/api/workflows/:id/start-async`
2. The AI app publishes an Inngest event
3. The Inngest dev server (port 8288) receives the event and dispatches the workflow
4. Each workflow step executes as a separate Inngest step with:
   - **Automatic retries**: Failed steps retry with exponential backoff
   - **Checkpointing**: Completed steps are not re-executed on retry
   - **Delays**: Steps can sleep or wait for events
   - **Concurrency control**: `foreach` steps respect concurrency limits

### Middleware

The Mastra Inngest client uses `realtimeMiddleware` to enable streaming events from workflow steps back to the web app.

### Dev Server

The Inngest dev server runs at `http://localhost:8288` and provides a dashboard for inspecting function runs, viewing step execution, and debugging failures.

```bash
docker compose up inngest
```

---

## Related Documentation

- [Agents](./Agents.md) -- Agent details and capabilities
- [Tools and Integrations](./Tools%20and%20integrations.md) -- Tools used within workflow steps
- [AI App Overview](./README.md) -- App-level architecture
- [Work Simulations Feature](../../Features/Work%20simulations.md) -- End-to-end user journey
