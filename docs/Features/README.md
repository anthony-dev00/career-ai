# Features

End-to-end documentation for every user-facing feature in ThorneAI. Each doc traces the complete journey from user action to final result.

---

## Feature Map

| Feature | Description | Apps Involved | Key User Route |
|---------|-------------|---------------|----------------|
| [CV Analysis](./CV%20analysis.md) | Upload a CV, get scored feedback, edit, and export | Web, Service, Print | `/cv/new` |
| [AI Interviews](./AI%20interviews.md) | Practice interviews with real-time AI voice feedback | Web, ElevenLabs | `/interview/new` |
| [Speech Coaching](./Speech%20coaching.md) | Record speech, get prosody and clarity analysis | Web, Service, Deepgram | `/speech/coach` |
| [Work Simulations](./Work%20simulations.md) | AI-generated workplace learning exercises | Web, AI, Service | `/simulations/new` |
| [Portfolio](./Portfolio.md) | Curate student-ready showcase items from curriculum work and AI sessions | Web | `TBD UI (API: /api/portfolio)` |

---

## System Overview

How each app contributes to the feature set:

```mermaid
graph LR
    subgraph User
        Browser[Browser]
    end

    subgraph web["Web App (Next.js)"]
        Pages[Pages & UI]
        API[API Routes]
    end

    subgraph service["Service App (FastAPI)"]
        Endpoints[REST Endpoints]
        Celery[Celery Workers]
        LiveKit[LiveKit Agent]
    end

    subgraph ai["AI App (Mastra)"]
        Agents[AI Agents]
        Workflows[AI Workflows]
    end

    subgraph print["Print App"]
        PDFGen[PDF Generator]
    end

    subgraph external["External Services"]
        ElevenLabs[ElevenLabs]
        Deepgram[Deepgram]
        OpenAI[OpenAI]
        Pinecone[Pinecone]
        Inngest[Inngest]
        R2[Cloudflare R2]
    end

    Browser --> Pages
    Pages --> API

    API -->|CV Analysis| Endpoints
    API -->|Work Simulations| Workflows
    API -->|PDF Export| PDFGen

    Endpoints -->|Audio processing| Celery
    Endpoints -->|Voice agent| LiveKit
    Endpoints -->|Storage| R2

    Workflows -->|Durable execution| Inngest
    Workflows -->|LLM calls| OpenAI
    Workflows -->|RAG| Pinecone

    Pages -->|AI Interviews| ElevenLabs
    Pages -->|Speech capture| Deepgram
```

---

## Reading Guide

Each feature document follows the same structure:

1. **Overview** -- What the feature does and who uses it
2. **Sequence diagram** -- Mermaid diagram showing the full request flow across apps
3. **User journey** -- Step-by-step walkthrough from the user's perspective
4. **Technical details** -- Scoring, processing, and data models
5. **Related docs** -- Links to app-level documentation for deeper dives

Start with the feature you are working on. If you need to understand how a specific app handles its part, follow the links to the [Apps documentation](../Apps/).

---

## Related Documentation

- [Apps Overview](../Apps/README.md) -- All applications in the monorepo
- [AI App](../Apps/AI/) -- Agents, workflows, and tools
- [Service App](../Apps/Service/) -- Backend API and processing pipelines
- [Web App](../Apps/Web/) -- Frontend pages and components
- [System Architecture](../Architecture/README.md) -- How apps communicate
