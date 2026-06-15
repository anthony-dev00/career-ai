# CV Analysis Pipeline

Orchestrated pipeline that extracts, analyzes, and scores CV documents through 13 specialized analyzers.

---

## Pipeline Overview

```mermaid
flowchart TD
    A[User uploads PDF] --> B[Store PDF in R2]
    B --> C[Create CVAnalysisSession]
    C --> D[POST /cv/sessions/:id/start]
    D --> E[Debit credits]
    E --> F[Create Redis job — PENDING]
    F --> G[PDF text extraction]
    G --> H[Section extraction]
    H --> I[13 parallel analyzers]
    I --> J[Overall scoring]
    J --> K[Final report assembly]
    K --> L[Store results in DB]
    L --> M[Job status → COMPLETED]
    M --> N[SSE notifies client]

    E -- failure --> R[Refund credits]
    I -- failure --> R
```

## API Endpoints

| Method | Path | Description |
|---|---|---|
| `GET` | `/cv/health` | Health check for CV service |
| `GET` | `/cv/sessions` | List all CV sessions for the authenticated user |
| `POST` | `/cv/sessions` | Upload a PDF and create a new analysis session |
| `POST` | `/cv/sessions/{id}/start` | Start analysis on a session (triggers job creation) |
| `GET` | `/cv/sessions/{id}` | Get session details and analysis results |
| `GET` | `/cv/sessions/{id}/jobs/{job_id}/status` | Poll job status (SSE stream) |
| `POST` | `/cv/sessions/{id}/jobs/{job_id}/cancel` | Cancel a running analysis job |
| `GET` | `/cv/sessions/{id}/jobs` | List all jobs for a session |
| `GET` | `/cv/sessions/{id}/export` | Export the final analysis report |

## Job Management

Jobs use a Redis-backed state machine to track analysis progress:

```
PENDING → RUNNING → COMPLETED
                  → FAILED
```

- **PENDING**: Job created, queued for processing.
- **RUNNING**: Orchestrator actively processing. Progress updates streamed via SSE.
- **COMPLETED**: All analyzers finished, results stored in the database.
- **FAILED**: An error occurred. Credits are refunded automatically.

The web app subscribes to the SSE endpoint at `GET /cv/sessions/{id}/jobs/{job_id}/status` to receive real-time progress updates. Each SSE event includes the current pipeline stage and percentage complete, allowing the UI to render a live progress indicator.

## The 13 Analyzers

All analyzers run in parallel after section extraction completes:

| # | Analyzer | Evaluates |
|---|---|---|
| 1 | Contact | Completeness and format of contact information |
| 2 | Summary | Quality, relevance, and impact of the professional summary |
| 3 | Experience | Work history structure, action verbs, quantified achievements |
| 4 | Education | Degree relevance, institution details, formatting |
| 5 | Skills | Skill categorization, relevance to target roles, coverage gaps |
| 6 | Projects | Project descriptions, technologies used, outcomes |
| 7 | Certifications | Certification validity, relevance, recency |
| 8 | Achievements | Specificity, measurability, impact of stated achievements |
| 9 | Languages | Language proficiency levels and formatting |
| 10 | Publications | Publication formatting, relevance, citation style |
| 11 | Volunteer | Volunteer experience relevance and presentation |
| 12 | References | Reference section presence and formatting |
| 13 | Overall | Cross-section consistency, ATS compatibility, general impression |

Each analyzer produces a section score, detailed feedback, and improvement suggestions. The Overall analyzer synthesizes all section results into a final composite score.

## Credit Consumption

Billing is enforced in two phases:

1. **Preflight gate (no charge)** at session creation/start:
   - Calls the shared `CreditService` with `amount_override=0` before upload storage or heavy compute.
   - The gate now enforces the same invisible-governance checks used by the web session routes:
     - pooled contract expiry
     - member suspension
     - max concurrent active sessions
     - per-module daily limits
     - cross-module daily total limits
   - These checks now apply consistently for both `INDIVIDUAL` and `POOLED` billing models.
2. **Completion debit (single charge)** when the job reaches completion:
   - Debits `cv_analysis` once per session and persists a `CreditTransaction`.
   - Duplicate protection checks transaction metadata (`session_id`) across both billing models:
     - wallet-backed debits (`wallet_id` path)
     - pooled debits (`organization_id` path)
   - Completion debits use the same durable rule as other long-running modules: once the job succeeds, the debit is still recorded even if the wallet is already overdrawn.

This keeps long-running jobs from being charged twice while still blocking clearly ineligible requests up front.

## File Storage

- PDFs are uploaded to Cloudflare R2 on session creation.
- The `CVAnalysisSession` record stores a `fileUrl` pointing to the R2 object.
- The orchestrator fetches the PDF from R2 when the job starts.

## Related Docs

- [Service README](./README.md) -- service overview and setup
- [Speech Analysis Pipeline](./Speech%20analysis%20pipeline.md) -- audio processing pipeline
