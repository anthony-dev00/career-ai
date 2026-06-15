# Simulation Management

Managing work simulation templates, generation, and visibility from the admin portal.

---

## What Are ReadyMadeWorkSimulations?

ReadyMadeWorkSimulations are pre-generated workplace scenario templates that users can launch from `/simulations/new`. Each simulation contains structured tasks with multiple scene types (Description, Choice, Classify, Interaction) designed to test practical job skills.

Admins create and manage these templates through the admin portal. Once published and made visible, users in eligible organizations can access and run them.

## Template Library

**Route:** `/admin/work-simulations/library`

Browse all existing simulation templates. The library provides filtering and search to locate specific simulations.

| Column | Description |
|--------|-------------|
| Title | Simulation name |
| Cluster | Job family or industry category |
| Role | Target job role |
| Scenes | Number of scenes across all tasks |
| Visibility | Which organizations can see this simulation |
| Status | Active or draft |

### Toggling Visibility

Each template can be toggled on or off directly from the library view. Hiding a template removes it from user-facing listings without deleting the content.

## Template Editor

**Route:** `/admin/work-simulations/templates/[id]`

Preview and review individual simulation templates. The editor displays the full structure of a simulation.

### Preview Capabilities

- View all tasks and their scenes in order
- Read Description scene content
- Review Choice scene questions and answer options
- Inspect Classify scene categories and items
- Preview Interaction scene character prompts and expected dialogue flow

## Batch Generation

**Route:** `/admin/work-simulations/generate`

Generate new simulation templates in bulk by selecting cluster and role combinations.

```mermaid
flowchart TD
    A[Admin selects cluster/role combos] --> B[Submit generation request]
    B --> C[Inngest workflow triggered]
    C --> D[AI agents generate content]
    D --> E[Scenes created per task]
    E --> F[Persisted as ReadyMadeWorkSimulation]
    F --> G[Available in template library]
```

### Generation Process

1. **Select combinations:** Choose one or more cluster/role pairs (e.g., "Healthcare / Nursing Assistant", "Technology / Junior Developer").
2. **Submit:** The admin triggers the batch generation.
3. **Inngest workflow:** A background job is dispatched via Inngest to handle the generation asynchronously.
4. **AI content creation:** AI agents generate the simulation structure -- tasks, scenes, questions, dialogue scripts, and scoring rubrics.
5. **Persistence:** Completed simulations are saved as `ReadyMadeWorkSimulation` records in the database.
6. **Review:** Generated simulations appear in the template library for admin review before being made visible.

## Generation Tracking

**Route:** `/admin/work-simulations/generations`

Monitor the progress of batch generation jobs.

| Column | Description |
|--------|-------------|
| Batch ID | Unique identifier for the generation batch |
| Cluster | Job family being generated |
| Role | Target role |
| Status | Pending, In Progress, Completed, Failed |
| Scenes Generated | Count of scenes created so far |
| Started | Timestamp when generation began |
| Completed | Timestamp when generation finished |

Failed generations can be retried from this page.

## Visibility Modes

Control which organizations can access each simulation template.

| Mode | Description |
|------|-------------|
| `ALL_ORGS` | Visible to users in every organization |
| `SELECTED_ORGS` | Visible only to users in specifically chosen organizations |

Visibility is set per simulation template and can be changed at any time from the template library or editor. Changing visibility takes effect immediately -- users in newly excluded organizations will no longer see the simulation in their listings.

## End-to-End Flow

```mermaid
flowchart TD
    A[Admin selects cluster + role] --> B[Trigger batch generation]
    B --> C[Inngest dispatches workflow]
    C --> D[AI agents create simulation content]
    D --> E[ReadyMadeWorkSimulation saved]
    E --> F[Admin reviews in template library]
    F --> G{Approve?}
    G -->|Yes| H[Set visibility: ALL_ORGS or SELECTED_ORGS]
    G -->|No| I[Edit or regenerate]
    H --> J[Users see simulation in /simulations/new]
    J --> K[User launches simulation]
    K --> L[Per-scene scoring]
    L --> M[Results at /simulations/id/results]
```

## Related Documentation

- [Admin Portal Overview](./README.md)
- [Dashboard Features](../Web/Dashboard%20features.md) -- user-facing simulation experience
- [Organizations](./Organizations.md) -- org visibility configuration
