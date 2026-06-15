# Speech Coaching

Record a speech with real-time transcription, get detailed analysis of vocal delivery, and receive AI coach feedback on how to improve.

---

## Request Flow

```mermaid
sequenceDiagram
    actor User
    participant Web as Web App
    participant DG as Deepgram
    participant Service as Service App
    participant R2 as Cloudflare R2
    participant Extractors as 5 Extractors
    participant Coach as LLM Coach
    participant DB as Database

    User->>Web: Start recording at /speech/coach
    Web->>DG: POST /speech/refresh-token
    DG-->>Web: Streaming token

    loop Real-time Transcription
        User->>DG: Audio stream (microphone)
        DG-->>Web: Transcript chunks (WebSocket)
    end

    User->>Web: Stop recording
    Web->>Service: Upload audio
    Service->>R2: Store audio file

    Web->>Service: POST /speech/sessions/{id}/analyze
    Service->>Extractors: Run 5 extractors in parallel
    Extractors-->>Service: Raw metrics
    Service->>Service: Fusion (combine metrics)
    Service->>Coach: LLM coach analysis
    Coach-->>Service: Coach feedback
    Service->>DB: Store results

    User->>Web: View results at /speech/{id}/results
    Web->>DB: Read analysis + feedback
    Web-->>User: Metrics, visualizations, coach advice
```

---

## User Journey

### 1. Record

The user navigates to `/speech/coach` and starts recording. The web app:

- Requests a Deepgram streaming token via `POST /speech/refresh-token`
- Opens a WebSocket connection to Deepgram for real-time transcription
- Streams microphone audio to Deepgram while displaying live transcript text

The user sees their words appear on screen as they speak, providing immediate feedback on pacing and clarity.

### 2. Upload

When the user stops recording, the audio file is uploaded to the Service app, which stores it in Cloudflare R2 for later retrieval and re-analysis.

### 3. Analyze

The web app triggers analysis via `POST /speech/sessions/{id}/analyze`. The Service app runs a three-stage pipeline:

**Stage 1: Extraction** -- Five extractors run in parallel, each measuring different aspects of the speech.

**Stage 2: Fusion** -- Raw metrics from all extractors are combined and normalized into a unified analysis profile.

**Stage 3: Coach** -- An LLM-based coach receives the fused metrics and generates personalized feedback with specific, actionable suggestions.

### 4. Review Results

The user views results at `/speech/{id}/results`. The results page shows quantitative metrics, visualizations, and the coach's narrative feedback.

### 5. Curriculum Launches

When Speech Coach is launched from a curriculum lesson, the lesson deep link includes:

- `fromLesson=true` — **required** for curriculum launches
- `curriculumClassId` — **required** string identifier for the class (e.g., `"class-abc123"`)
- `curriculumLessonId` — **required** string identifier for the lesson (e.g., `"lesson-xyz789"`)
- `context` — **required** base64-encoded JSON containing `script`, `careerCluster`, and `role`
- `returnTo` — **optional** URL to navigate back to after the session

`curriculumClassId` and `curriculumLessonId` are string identifiers for the class and lesson respectively. When present, they are persisted on the `LessonToolSession` record and used to drive navigation (e.g., returning users to a specific lesson within a class). They are required for curriculum-linked navigation flows and optional for standalone sessions.

The speech launch page decodes that lesson context, preloads the lesson script into the speech session, and shows a **Return to Lesson** action throughout the recording and results flow.

When the user reaches the results page, the web app writes a `LessonToolSession` row for the lesson with:

- `toolType = SPEECH_COACH`
- `speechSessionId = {speech session id}`
- `score = {computed speech score}`
- `status = COMPLETED`

The lesson page then reads the latest lesson tool session and shows a completion card with the speech score.

---

## 5 Extractors

Each extractor processes the audio and/or transcript independently:

| Extractor | What It Measures | Key Metrics |
|-----------|-----------------|-------------|
| **Prosody** | Vocal melody and expression | Pitch range, pitch variation, intonation patterns |
| **Pacing** | Speed and rhythm of delivery | Words per minute, pause frequency, pause duration, rhythm consistency |
| **Clarity** | How clearly words are articulated | Articulation score, filler word count, mumbling detection |
| **Volume** | Loudness and dynamic range | Average volume, volume variation, projection consistency |
| **Structure** | Organization of spoken content | Logical flow, transition usage, opening/closing strength |

---

## Coach Feedback

The LLM coach receives the fused metrics from all 5 extractors and produces:

- **Summary**: Overall assessment of the speech delivery
- **Strengths**: What the speaker does well, with specific examples from the recording
- **Areas for improvement**: Targeted suggestions ranked by impact
- **Practice exercises**: Concrete drills to address weaknesses (e.g., breathing exercises for volume control, pause practice for pacing)

The coach feedback is structured for display as cards on the results page, with each suggestion tied to a specific metric.

---

## Key Routes

| Route | Description |
|-------|-------------|
| `/speech/coach` | Recording interface with live transcription |
| `/speech/{id}/results` | Analysis results and coach feedback |
| `POST /speech/refresh-token` | Deepgram token endpoint |
| `POST /speech/sessions/{id}/analyze` | Trigger analysis pipeline |

---

## Related Documentation

- [Web App](../Apps/Web/) -- Frontend recording and results UI
- [Service App](../Apps/Service/) -- Audio processing and extractor pipeline
- [Features Overview](./README.md) -- All features
