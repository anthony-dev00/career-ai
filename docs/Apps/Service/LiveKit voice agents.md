# LiveKit Voice Agents

Real-time voice infrastructure powering interactive simulation conversations with AI-driven scene agents.

---

## What LiveKit Does Here

LiveKit provides the real-time audio transport layer for voice interaction scenes. Users have spoken conversations with an AI agent that plays a character in a simulated scenario (e.g., a difficult client call, a job interview). The agent listens via Deepgram STT, thinks via an LLM, and speaks via ElevenLabs TTS -- all in real time over a LiveKit room.

## Connection Flow

```mermaid
sequenceDiagram
    participant U as User (Browser)
    participant W as Web App
    participant S as Service API
    participant LK as LiveKit Server
    participant AG as Agent Worker
    participant DG as Deepgram
    participant OAI as OpenAI
    participant 11 as ElevenLabs

    U->>W: Click "Start Conversation"
    W->>S: POST /voice/v1/.../connect
    S->>LK: Create room + generate token
    S-->>W: Return LiveKit token + room info
    W->>LK: Connect with token
    LK->>AG: Agent joins room

    loop Each turn
        U->>LK: Speak (audio stream)
        LK->>DG: STT (real-time)
        DG-->>AG: Transcript
        AG->>OAI: Generate response
        OAI-->>AG: Text response
        AG->>11: TTS
        11-->>LK: Audio stream
        LK-->>U: Hear agent response
        AG->>AG: Dispatch Celery scoring task
    end

    U->>W: Click "End Conversation"
    W->>S: POST /voice/v1/.../end
    S->>LK: Close room
```

## API Endpoints

| Method | Path | Description |
|---|---|---|
| `POST` | `/voice/v1/work-simulations/interaction-scenes/sessions/{id}/connect` | Generate LiveKit token and join agent to room |
| `GET` | `/voice/v1/work-simulations/interaction-scenes/sessions/{id}/snapshot` | Get current session state snapshot |
| `POST` | `/voice/v1/work-simulations/interaction-scenes/sessions/{id}/end` | End the conversation and close the room |
| `GET` | `/voice/v1/work-simulations/interaction-scenes/audio/{encoded_key}` | Proxy audio files from R2 |
| `WS` | `/voice/v1/work-simulations/interaction-scenes/scenes/{id}/ws` | WebSocket for real-time scene events |

## InteractionSceneAgent

The agent class extends `livekit.agents.Agent` and is the core of the voice interaction system.

### Initialization

The agent is initialized with:

- **Scene content** -- the scenario description, character persona, and context.
- **Objectives** -- learning goals the user should work toward during the conversation.
- **Resume state** -- optional JSON payload for reconnecting to an interrupted session.

Dynamic instructions are built from the interaction context, so each scene produces a uniquely configured agent.

### Lifecycle

1. **`on_enter()`** -- agent joins the room and delivers an opening greeting based on the scene's character.
2. **`on_user_turn_completed()`** -- fires after the user finishes speaking. The agent processes the transcript and generates a response.
3. **`on_agent_response()`** -- fires after the agent speaks. Triggers Celery scoring for the completed turn.

### Turn Management

- **Turn budget** -- configurable maximum number of turns per session.
- **Max duration** -- time limit for the entire conversation.
- When either limit is reached, the agent delivers a closing statement and ends the session.

### Objective Tracking

Objectives are loaded from the scene configuration. As the conversation progresses, the agent tracks which objectives the user has addressed. This state is included in scoring context so the LLM evaluator can assess objective completion.

### Voice Customization

Each scene can specify:

- **Voice ID** -- selects the ElevenLabs voice for the agent character.
- **TTS model** -- controls voice quality and latency tradeoffs.

## Audio Capture

The agent captures user audio from LiveKit audio tracks and stores recordings to R2. Each turn's audio is saved as a separate object, referenced by the turn record in the database. These audio files are later fetched by Celery workers for speech analysis scoring.

## Async Scoring

After each turn completes, the agent dispatches a Celery task to score the turn. Scoring runs in the background and results are published to Redis pubsub. The web app receives scores in near-real-time without blocking the conversation flow. See [Celery Workers](./Celery%20workers.md) for scoring details.

## Session Persistence

Session state is persisted to the database after each turn. This includes:

- Turn history (transcripts and timestamps)
- Audio artifact references (R2 keys)
- Objective progress
- Agent chat history for multi-turn context

### Reconnection

If a user disconnects (network issues, browser refresh), they can reconnect to the same session. The `resumeStateJson` payload restores the agent's context, chat history, and objective state so the conversation continues seamlessly.

## How to Run

```bash
# Start the LiveKit agent worker
pnpm dev:livekit
```

The worker entrypoint is at `lib/voice/work_simulations/interaction_scene/livekit/worker_entrypoint.py`. On startup, it initializes Postgres and Redis connections, then registers the agent with the LiveKit server.

## Required Environment Variables

| Env Var | Purpose |
|---|---|
| `LIVEKIT_URL` | LiveKit server WebSocket URL |
| `LIVEKIT_API_KEY` | API key for LiveKit room management |
| `LIVEKIT_API_SECRET` | API secret for token generation |
| `DEEPGRAM_API_KEY` | Deepgram API key for real-time STT |
| `ELEVENLABS_API_KEY` | ElevenLabs API key for TTS |

## Related Docs

- [Service README](./README.md) -- service overview and setup
- [Celery Workers](./Celery%20workers.md) -- async turn scoring dispatched by the agent
- [Speech Analysis Pipeline](./Speech%20analysis%20pipeline.md) -- audio analysis used in scoring
