# Celery Workers

Async task queue for scoring voice interaction turns in the background using LLM evaluation and speech analysis.

---

## What Celery Does Here

During a voice interaction scene, each user turn needs to be scored against a rubric. This scoring involves fetching audio from R2, running the speech analysis pipeline, and calling an LLM for evaluation -- work that is too slow to do synchronously. Celery handles this asynchronously so the conversation continues without blocking.

## Architecture

```mermaid
flowchart LR
    A[Voice Agent] -- enqueue task --> B[(Redis Broker)]
    B --> C[Celery Worker]
    C --> D[Fetch audio from R2]
    D --> E[Run speech analysis]
    E --> F[LLM scoring with rubric]
    F --> G[Publish scores to Redis pubsub]
    F --> H[(Redis Result Backend)]
```

- **Broker**: Redis -- receives task messages from the API/voice agent.
- **Result Backend**: Redis -- stores task results and status.
- **Queue**: `interaction-scoring` -- dedicated queue for turn scoring tasks.

## Main Task: Turn Scoring

When a user completes a turn in a voice interaction, a Celery task is dispatched with the turn data. The task performs these steps:

1. **Fetch audio** -- downloads the turn's audio recording from R2 via HTTP proxy.
2. **Run speech analysis** -- executes the full speech extraction pipeline on the audio.
3. **LLM scoring** -- sends the transcript, speech features, and scoring rubric to an LLM.
4. **Publish results** -- pushes scores to Redis pubsub so the voice agent and web app receive them in real time.

### Scoring Output

Each scored turn produces:

| Field | Description |
|---|---|
| `llmScore` | LLM-evaluated score based on rubric criteria |
| `audioScore` | Score derived from speech analysis features |
| `finalScore` | Weighted combination of LLM and audio scores |
| `rationale` | Explanation of why the score was given |
| `suggestions` | Specific improvement recommendations |
| `objectiveContext` | How the turn relates to the scene's learning objectives |

## Task Status Tracking

Each task moves through these states:

```
queued → running → completed
                 → failed
```

The status record includes an `attempts` counter for tracking retries.

## Configuration

| Env Var | Purpose | Default |
|---|---|---|
| `CELERY_BROKER_URL` | Redis connection string for the broker | `redis://localhost:6379/0` |
| `CELERY_RESULT_BACKEND` | Redis connection string for results | `redis://localhost:6379/0` |
| `CELERY_QUEUE` | Queue name for task routing | `interaction-scoring` |
| `CELERY_LOG_LEVEL` | Logging verbosity | `INFO` |
| `CELERY_CONCURRENCY` | Number of worker processes | `5` |

## How to Run

```bash
# Start workers in development mode
pnpm dev:service:workers
```

The worker entrypoint is at `workers/main.py` and supports `start` and `dev` commands. In dev mode, workers auto-reload on code changes.

## Monitoring

- **Task state**: query Redis directly for task status and results.
- **Worker logs**: Celery logs to stdout with the configured log level. Look for task IDs to trace individual scoring runs.
- **Queue depth**: monitor the `interaction-scoring` queue length in Redis to detect backlogs.

## Related Docs

- [Service README](./README.md) -- service overview and setup
- [Speech Analysis Pipeline](./Speech%20analysis%20pipeline.md) -- the extraction pipeline workers invoke
- [LiveKit Voice Agents](./LiveKit%20voice%20agents.md) -- the system that dispatches scoring tasks
