# AI Interviews

Practice job interviews with an AI interviewer through real-time voice conversation, then receive scored feedback across 8 dimensions.

---

## Request Flow

```mermaid
sequenceDiagram
    actor User
    participant Web as Web App
    participant EL as ElevenLabs
    participant Webhooks as Web Webhooks
    participant DB as Database

    User->>Web: Start interview at /interview/new
    Web->>DB: Create InterviewSession
    Web->>EL: Connect voice widget

    loop Interview Conversation
        User->>EL: Speak (audio stream)
        EL->>EL: AI processes and responds
        EL->>User: AI voice response
        EL->>Webhooks: POST /api/interview/elevenlabs/webhooks
        Webhooks->>DB: Store InterviewTranscript turn
    end

    User->>Web: End interview
    Web->>DB: Trigger scoring
    DB->>DB: Compute InterviewSessionScore (8 dimensions)

    User->>Web: View scores at /interview/{id}/score
    Web->>DB: Read scores
    Web-->>User: Detailed feedback
```

---

## User Journey

### 1. Start Interview

The user navigates to `/interview/new` and configures their session (role, difficulty, focus areas). The web app creates an `InterviewSession` record and initializes the ElevenLabs voice widget.

### 2. Voice Conversation

The ElevenLabs widget establishes a real-time audio connection. The AI interviewer:

- Asks role-appropriate questions
- Listens to the user's spoken responses
- Follows up with probing questions based on answers
- Adapts difficulty and direction throughout the session

Each conversational turn is captured via webhooks and stored as an `InterviewTranscript` record.

### 3. Webhook Capture

ElevenLabs sends events to the web app's webhook endpoint at `POST /api/interview/elevenlabs/webhooks`. These events include:

- Transcript of each user utterance
- AI interviewer responses
- Timing and turn metadata

The webhook handler validates the payload signature and persists each turn to the database.

### 4. Scoring

When the interview ends, the system scores the session across 8 dimensions. Scores are computed from the full transcript and stored as an `InterviewSessionScore` record.

### 5. View Results

The user reviews their performance at `/interview/{id}/score` with per-dimension breakdowns and actionable feedback.

---

## 8 Scoring Dimensions

| Dimension | What It Measures |
|-----------|-----------------|
| **Content** | Relevance and depth of answers to the questions asked |
| **Technical Depth** | Accuracy and sophistication of technical knowledge demonstrated |
| **Behavioral Structure** | Use of structured frameworks (STAR method, etc.) for behavioral questions |
| **Seniority** | Communication style and answer complexity appropriate to the target level |
| **Conciseness** | Ability to deliver clear answers without unnecessary rambling |
| **Relevance** | How well answers relate to the specific role and industry |
| **Communication Clarity** | Articulation, coherence, and logical flow of responses |
| **Confidence** | Vocal assurance, decisiveness, and composure under pressure |

Each dimension is scored independently. The results page shows individual scores with specific examples from the transcript that influenced each rating.

---

## ElevenLabs Integration

### Voice Widget

The web app embeds an ElevenLabs conversational AI widget that handles:

- Real-time audio streaming (user microphone to ElevenLabs servers)
- AI voice synthesis for interviewer responses
- Turn detection and conversation management

### Signature Endpoint

The web app provides a signature endpoint that the voice widget calls to authenticate its connection. This ensures only authorized sessions can use the voice service.

### Webhooks

ElevenLabs posts events to `POST /api/interview/elevenlabs/webhooks` during and after the conversation. The web app:

1. Validates the webhook signature
2. Parses the event payload
3. Maps events to the correct `InterviewSession`
4. Persists transcript turns and metadata

---

## Key Routes

| Route | Description |
|-------|-------------|
| `/interview/new` | Configure and start a new interview |
| `/interview/{id}` | Active interview session |
| `/interview/{id}/score` | Post-interview scoring and feedback |
| `/api/interview/elevenlabs/webhooks` | Webhook receiver for ElevenLabs events |

---

## Related Documentation

- [Web App](../Apps/Web/) -- Frontend interview UI components
- [Features Overview](./README.md) -- All features
