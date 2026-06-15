# Data Model

Overview of the ThorneAI database schema, organized by domain. The primary database (`thorneai`) is managed by Prisma and contains the product's tenant, coaching, simulation, and curriculum data.

---

## Entity Relationship Diagram

```mermaid
erDiagram
    User ||--o{ OrganizationMember : "belongs to"
    Organization ||--o{ OrganizationMember : "has"
    User ||--o{ UserProfile : "has"
    User ||--o{ CreditWallet : "owns"
    CreditWallet ||--o{ CreditTransaction : "records"

    User ||--o{ CVAnalysisSession : "creates"
    CVAnalysisSession ||--o{ CVAnalysisData : "produces"

    User ||--o{ SpeechCoachSession : "creates"
    SpeechCoachSession ||--o{ SpeechCoachAnalysisData : "produces"
    SpeechCoachSession ||--o{ SpeechCoachSessionTranscript : "contains"

    User ||--o{ SimulationSession : "creates"
    SimulationSession ||--o{ SimulationTask : "contains"
    SimulationTask ||--o{ SimulationScene : "contains"
    SimulationScene ||--o{ InteractionConversationSession : "spawns"
    InteractionConversationSession ||--o{ InteractionConversationTurn : "contains"
    InteractionConversationTurn ||--o{ InteractionTurnScore : "scored by"

    User ||--o{ InterviewSession : "creates"
    InterviewSession ||--o{ InterviewTranscript : "records"
    InterviewSession ||--o{ InterviewSessionScore : "scored by"

    Organization ||--o{ UserInvite : "sends"
    Organization ||--o{ Class : "owns"
    User ||--o{ Class : "teaches"
    Class ||--o| ClassCurriculum : "delivers"
    CurriculumTemplate ||--o{ CurriculumUnit : "contains"
    CurriculumUnit ||--o{ CurriculumWeek : "contains"
    CurriculumWeek ||--o{ CurriculumLesson : "contains"
    CurriculumWeek ||--o| CurriculumQuiz : "contains"
    CurriculumWeek ||--o| CurriculumTest : "contains"
    CurriculumQuiz ||--o{ CurriculumQuestion : "owns"
    CurriculumTest ||--o{ CurriculumQuestion : "owns"
    ClassCurriculum ||--o{ ClassCurriculumUnit : "clones"
    ClassCurriculumUnit ||--o{ ClassCurriculumWeek : "clones"
    ClassCurriculumWeek ||--o{ ClassCurriculumLesson : "clones"
    ClassCurriculumWeek ||--o| ClassCurriculumQuiz : "clones"
    ClassCurriculumWeek ||--o| ClassCurriculumTest : "clones"
    ClassCurriculumQuiz ||--o{ ClassCurriculumQuestion : "owns"
    ClassCurriculumTest ||--o{ ClassCurriculumQuestion : "owns"
    ClassEnrollment ||--o{ StudentLessonProgress : "drives progress"
    AdminSimulationGenerationBatch ||--o{ SimulationGenerationJob : "contains"
    SimulationGenerationJob ||--o{ ReadyMadeWorkSimulation : "produces"
```

---

## Domain Groups

### Auth and Users

| Model | Description |
|---|---|
| `User` | Core user account with email, status, and auth credentials |
| `UserProfile` | Extended profile data (bio, avatar, preferences) |
| `UserStatus` (enum) | Account state: active, suspended, etc. |
| `PasswordResetToken` | Time-limited tokens for password recovery |

### Organizations and Billing

| Model | Description |
|---|---|
| `Organization` | Tenant entity representing a school or coaching business |
| `OrganizationMember` | Join table linking users to organizations with roles |
| `UserInvite` | Pending invitations to join an organization |
| `CreditWallet` | Per-user credit balance for metered features |
| `CreditTransaction` | Ledger of credit debits and top-ups |
| `CreditTransactionType` (enum) | Transaction categories: purchase, usage, refund, etc. |

### CV Analysis

| Model | Description |
|---|---|
| `CVAnalysisSession` | A single CV review session tied to an uploaded document |
| `CVAnalysisData` | Structured analysis output (scores, suggestions, section breakdowns) |

### Speech Coaching

| Model | Description |
|---|---|
| `SpeechCoachSession` | A speech practice or assessment session |
| `SpeechCoachAnalysisData` | ML-generated speech metrics (pace, filler words, clarity) |
| `SpeechCoachSessionTranscript` | Full transcription of the speech session |

### Simulations

| Model | Description |
|---|---|
| `SimulationSession` | A user's attempt at a work simulation |
| `SimulationTask` | A discrete task within a simulation |
| `SimulationScene` | A single scene within a task; type determines interaction model |
| `SimulationSceneType` (enum) | `CHOICE`, `CLASSIFY`, `INTERACTION`, `DESCRIPTION` |
| `ReadyMadeWorkSimulation` | Pre-built simulation template available for users |
| `SimulationWorkflowRunAccess` | Tracks Inngest workflow runs for simulation generation |

**Scene type sub-models:**

| Model | Description |
|---|---|
| `InteractionConversationSession` | Real-time voice conversation for Interaction scenes |
| `InteractionConversationTurn` | A single utterance within an interaction |
| `InteractionTurnScore` | Per-turn scoring (relevance, tone, accuracy) |

### Interviews

| Model | Description |
|---|---|
| `InterviewSession` | An AI-powered mock interview session |
| `InterviewTranscript` | Question-and-answer transcript |
| `InterviewSessionScore` | Overall and per-question scoring |
| `InterviewStatus` (enum) | Session state: pending, in_progress, completed, etc. |

### Curriculum and Class Delivery

| Model | Description |
|---|---|
| `CurriculumTemplate` | Master curriculum blueprint that stores publishable units, weeks, lessons, quizzes, and tests |
| `CurriculumUnit` / `CurriculumWeek` / `CurriculumLesson` | Ordered template hierarchy for instructional content |
| `CurriculumQuiz` / `CurriculumTest` / `CurriculumQuestion` | Template assessment entities used as the cloning source |
| `Class` | Teacher-owned classroom container inside an organization |
| `ClassEnrollment` | Membership join table connecting students to a class |
| `ClassCurriculum` | Class-scoped copy of a template assigned to one class |
| `ClassCurriculumUnit` / `ClassCurriculumWeek` / `ClassCurriculumLesson` | Teacher-editable clones that preserve `sourceXxxId` references back to the template |
| `ClassCurriculumQuiz` / `ClassCurriculumTest` / `ClassCurriculumQuestion` | Class-scoped assessment clones that students interact with |
| `StudentLessonProgress` / `StudentQuizSubmission` / `StudentTestSubmission` | Student-facing progress, attempts, and grading records tied to class-scoped content |

### Admin and Generation

| Model | Description |
|---|---|
| `Admin` | Admin user accounts (separate from regular users) |
| `AdminSimulationGenerationBatch` | A batch of simulation templates to generate |
| `SimulationGenerationJob` | Individual generation job within a batch |

---

## Key Relationships

**User as the central entity.** Every feature-specific session (CV, Speech, Interview, Simulation) belongs to a `User`. Users belong to one or more `Organization` records through the `OrganizationMember` join table.

**Simulation hierarchy.** Simulations have a four-level nesting: `SimulationSession` > `SimulationTask` > `SimulationScene` > scene-specific interactions. The `SimulationSceneType` enum determines which interaction model applies. Only `INTERACTION` scenes spawn `InteractionConversationSession` records with real-time voice turns.

**Credit system.** Each user has a `CreditWallet` that tracks their balance. Feature usage creates `CreditTransaction` records that debit the wallet.

**Admin generation pipeline.** Admins create generation batches, which spawn individual jobs. Each completed job produces a `ReadyMadeWorkSimulation` that users can later attempt.

**Curriculum delivery model.** Curriculum authoring happens on immutable template records. When a teacher assigns a template to a class, the system deep-clones the full hierarchy into class-scoped records (`ClassCurriculum*`) inside one transaction. Teachers edit only the class-scoped copies, while `sourceXxxId` fields preserve traceability back to the original template.

---

## Prisma to SQLAlchemy Sync

The service app (Python/FastAPI) accesses the same PostgreSQL database but uses SQLAlchemy instead of Prisma. Model definitions in the service app are auto-generated from the Prisma schema using the `sync-db` tooling. When the Prisma schema changes, run the sync to regenerate SQLAlchemy models.

The `thorneai_shadow` database is used exclusively by Prisma for migration diffing and should not be accessed directly.

---

## Related Documentation

- [System Architecture](./README.md) -- System diagram and request flows
- [Tech Stack](./Tech%20stack.md) -- Database versions and ORM details
