# System Architecture

ThorneAI is a multi-tenant SaaS platform for career coaching that combines CV analysis, AI-powered interviews, speech coaching, and work simulations.

---

## System Diagram

```mermaid
graph TB
    subgraph clients["Clients"]
        browser["Browser"]
    end

    subgraph apps["Applications"]
        web["apps/web<br/>Next.js 15<br/>:3000"]
        service["apps/service<br/>FastAPI<br/>:8000"]
        ai["apps/ai<br/>Mastra<br/>:4111"]
        print["apps/print<br/>Next.js 15<br/>:3200"]
        inngest["Inngest Dev Server<br/>:8288"]
    end

    subgraph datastores["Data Stores"]
        pg["PostgreSQL<br/>thorneai"]
        pg_shadow["PostgreSQL<br/>thorneai_shadow"]
        pg_ai["PostgreSQL<br/>thorneai-ai-sessions"]
        redis["Redis"]
    end

    subgraph external["External Services"]
        openai["OpenAI"]
        deepgram["Deepgram"]
        livekit["LiveKit"]
        pinecone["Pinecone"]
        elevenlabs["ElevenLabs"]
        r2["Cloudflare R2"]
    end

    browser -->|HTTP| web

    web -->|REST API| service
    web -->|Events| inngest
    web -->|Render requests| print
    web -->|Prisma| pg

    service -->|Celery tasks| redis
    service -->|SQLAlchemy| pg
    service -->|Audio processing| deepgram
    service -->|Voice agents| livekit

    ai -->|Functions| inngest
    ai -->|Mastra state| pg_ai
    ai -->|Vector search| pinecone
    ai -->|LLM calls| openai

    inngest -->|Triggers| ai
    inngest -->|State| redis

    print -->|Playwright PDF| browser
    pg_shadow -.->|Migration shadow| pg
```

---

## Key Request Flows

### CV Upload and Analysis

1. User uploads a CV through the web dashboard.
2. Web app stores the file in Cloudflare R2 and creates a `CVAnalysisSession` record.
3. Web app sends an Inngest event to trigger analysis.
4. Inngest dispatches the analysis workflow to the AI service (Mastra agents).
5. AI service calls OpenAI for content analysis, Pinecone for skills matching.
6. Results are written back to `CVAnalysisData` via Prisma.
7. Web app renders the analysis overview with server-side data fetching.

### Work Simulation Session

1. User selects a simulation from available `ReadyMadeWorkSimulation` records.
2. Web app creates a `SimulationSession` with associated `SimulationTask` records.
3. Each task contains `SimulationScene` records (Choice, Classify, Interaction, or Description types).
4. For Interaction scenes, a `InteractionConversationSession` is created with LiveKit for real-time voice.
5. The service app processes audio via Deepgram and scores turns in real time.
6. Final scores are aggregated and stored in the session.

### Admin Template Generation

1. Admin creates an `AdminSimulationGenerationBatch` with configuration.
2. Individual `SimulationGenerationJob` records are created for each template.
3. Inngest events trigger the AI service to generate simulation content.
4. Generated simulations are stored as `ReadyMadeWorkSimulation` records.
5. Admin reviews and publishes templates through the admin dashboard.

---

## Related Documentation

- [Auth Architecture](./auth.md) -- better-auth topology, plugin inventory, token flow, and cross-service JWKS verification
- [Data Model](./Data%20model.md) -- Database schema, entity relationships, and domain model groups
- [Tech Stack](./Tech%20stack.md) -- All technologies, versions, and where they are used
- [Apps Overview](../Apps/README.md) -- Individual app documentation and package dependencies
