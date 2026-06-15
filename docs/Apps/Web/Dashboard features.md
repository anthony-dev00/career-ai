# Dashboard Features

All user-facing feature modules available to authenticated users.

---

## Feature Overview

| Feature | Route Prefix | Description | Status |
|---------|-------------|-------------|--------|
| Dashboard | `/dashboard` | Main overview with activity feed and insights | Active |
| Curriculum | `/curriculum/*` | Learning shell for student delivery, template preview, and teacher management routes | In progress |
| CV Analysis | `/cv/*` | AI-powered CV review, scoring, and editing | Active |
| AI Interviews | `/interview/*` | Voice-based interview practice with scoring | Active |
| Speech Coaching | `/speech/*` | Speech recording and audio analysis with coaching | Active |
| Work Simulations | `/simulations/*` | AI-generated workplace scenario exercises | Active |
| Usage | `/usage` | Credit balance and transaction tracking | Active |
| Leaderboard | `/leaderboard` | Competitive ranking across users | Active |

---

## CV Analysis

**Routes:** `/cv/overview`, `/cv/new`, `/cv/history`, `/cv/templates`, `/cv/[id]/builder`, `/cv/[id]/results`

Upload a PDF resume and receive comprehensive AI-driven feedback. The system runs 13 parallel analyzers that evaluate the CV across multiple dimensions.

```mermaid
flowchart LR
    A[Upload PDF] --> B[Parse & Extract]
    B --> C[13 AI Analyzers]
    C --> D[Section Scores]
    C --> E[Overall Score]
    C --> F[Actionable Feedback]
    D --> G[Results Page]
    E --> G
    F --> G
    G --> H[Builder / Edit]
    H --> I[PDF Export]
```

### Key Pages

| Page | Route | Purpose |
|------|-------|---------|
| Overview | `/cv/overview` | Dashboard with scoring trends, strengths, risks, and action plan |
| New Analysis | `/cv/new` | Upload a PDF CV for analysis |
| History | `/cv/history` | Browse past analyses with scores and dates |
| Templates | `/cv/templates` | Browse and apply CV templates |
| Builder | `/cv/[id]/builder` | Edit CV content section by section |
| Results | `/cv/[id]/results` | Full analysis results with per-section breakdowns |

### Analysis Capabilities

- Section-by-section feedback (experience, education, skills, projects, etc.)
- Overall CV score with weighted dimensions
- ATS compatibility check
- Target role gap analysis
- Career timeline review
- Writing quality assessment (clarity, tone, conciseness)
- Skills landscape mapping
- Quick wins for immediate improvement

---

## Curriculum

**Routes:** `/curriculum`, `/curriculum/browse`, `/curriculum/templates/[templateId]`, `/curriculum/classes/[classId]`, `/curriculum/classes/[classId]/units/[unitId]`, `/curriculum/classes/[classId]/weeks/[weekId]`, `/curriculum/classes/[classId]/lessons/[lessonId]`, `/curriculum/classes/[classId]/quizzes/[quizId]`, `/curriculum/classes/[classId]/tests/[testId]`, `/curriculum/classes/[classId]/progress`, `/curriculum/manage`, `/curriculum/manage/classes`, `/curriculum/manage/classes/[classId]`, `/curriculum/manage/classes/[classId]/students`, `/curriculum/manage/classes/[classId]/lessons/[lessonId]/edit`, `/curriculum/manage/members`

The curriculum area now has its final dashboard route tree in place so student learning flows, template preview, and teacher or admin management work can proceed in parallel without route drift.

Current state:

- `/curriculum` redirects to `/curriculum/browse`
- the dashboard sidebar exposes Curriculum under a new Learning section
- immersive lesson, quiz, and test routes force the sidebar shell into collapsed mode
- all planned student, preview, and management routes resolve with placeholder shells instead of 404s

---

## AI Interviews

**Routes:** `/interview/overview`, `/interview/new`, `/interview/history`, `/interview/[id]`, `/interview/[id]/score`

Practice job interviews with an AI interviewer powered by ElevenLabs voice synthesis. Real-time transcription captures responses for scoring.

```mermaid
flowchart LR
    A[Start Session] --> B[AI Asks Question]
    B --> C[User Speaks]
    C --> D[Real-time Transcription]
    D --> E[AI Follow-up or Next Q]
    E --> B
    E --> F[Session Complete]
    F --> G[Score Across 8 Dimensions]
```

### Scoring Dimensions

| Dimension | What It Measures |
|-----------|-----------------|
| Content | Relevance and depth of answers |
| Technical Depth | Domain knowledge and specificity |
| Behavioral Structure | STAR method usage and story structure |
| Seniority | Appropriate level of leadership and ownership |
| Conciseness | Clarity without rambling |
| Relevance | Staying on topic |
| Communication Clarity | Articulation and coherence |
| Confidence | Delivery tone and assertiveness |

---

## Speech Coaching

**Routes:** `/speech/coach`, `/speech/overview`, `/speech/history`, `/speech/[id]`, `/speech/[id]/results`

Record a speech and receive detailed analysis of both content and delivery. The system uses Deepgram for real-time transcription and runs 5 parallel audio extractors for delivery analysis.

### Audio Extractors

| Extractor | What It Analyzes |
|-----------|-----------------|
| OpenSMILE | Prosodic features (pitch, energy, rhythm) |
| Librosa | Spectral features, tempo, MFCCs |
| Loudness | Volume consistency and dynamic range |
| Parselmouth | Voice quality (jitter, shimmer, harmonics) |
| VAD | Voice activity detection, pause patterns |

### Flow

```mermaid
flowchart TD
    A[Record Speech] --> B[Deepgram Transcription]
    A --> C[5 Audio Extractors]
    B --> D[Content Analysis]
    C --> D
    D --> E[Coach Feedback]
    E --> F[Results with Recommendations]
```

---

## Work Simulations

**Routes:** `/simulations/overview`, `/simulations/new`, `/simulations/history`, `/simulations/[id]`, `/simulations/[id]/[taskId]`, `/simulations/[id]/[taskId]/[sceneId]`, `/simulations/[id]/results`

AI-generated workplace scenarios that test practical job skills through interactive exercises. Each simulation contains multiple tasks, and each task contains scenes of different types.

### Scene Types

| Type | Format | Description |
|------|--------|-------------|
| Description | Textbook pages | Informational content the user reads to learn context |
| Choice | Quiz questions | Multiple-choice questions testing comprehension |
| Classify | Sorting exercises | Drag-and-drop categorization tasks |
| Interaction | Voice conversations | Real-time voice dialogue with an AI character |

### Structure

```mermaid
flowchart TD
    A[Simulation] --> B[Task 1]
    A --> C[Task 2]
    A --> D[Task N]
    B --> E[Scene: Description]
    B --> F[Scene: Choice]
    B --> G[Scene: Interaction]
    C --> H[Scene: Classify]
    C --> I[Scene: Choice]
    D --> J[...]
    G --> K[Per-Scene Scoring]
    F --> K
    H --> K
    K --> L[Results Page]
```

Each scoreable scene (Choice, Classify, Interaction) produces a per-scene score. The results page aggregates scores across all tasks.

---

## Usage

**Route:** `/usage`

Displays the user's credit balance, consumption history, and per-feature breakdown. Shows remaining monthly credits, bonus credits, and top-up balance. See [Credits and Usage](./Credits%20and%20usage.md) for system details.

---

## Leaderboard

**Route:** `/leaderboard`

Competitive view ranking users based on their activity and scores across features. Provides motivation through peer comparison within the platform.

## Related Documentation

- [Web App Overview](./README.md)
- [Credits and Usage](./Credits%20and%20usage.md) -- credit costs per feature
- [Admin Simulation Management](../Admin/Simulation%20management.md) -- how simulations are created
