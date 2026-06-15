# Apps

Index of all applications in the ThorneAI monorepo. Each app runs as an independent service with its own port, stack, and deployment target.

---

## App Summary

| App | Port | Stack | Description |
|---|---|---|---|
| [web](./Web/) | 3000 | Next.js 15, React 19, Tailwind v4, shadcn/ui | Main dashboard: CV analysis, AI interviews, speech coaching, simulations |
| [service](./Service/) | 8000 | Python 3.12, FastAPI, Celery, LiveKit | Backend API: audio processing, speech analysis, ML scoring, voice agents |
| [ai](./AI/) | 4111 | Node.js, Mastra framework | AI orchestration: agents, workflows, vector search, Inngest workers |
| [print](./Print/) | 3200 | Next.js 15, Playwright | PDF generation: renders CV templates and student reports as PDFs |
| inngest | 8288 | Docker | Job queue and workflow engine (dev server) |

---

## Package Dependencies

```mermaid
graph TD
    subgraph apps["Applications"]
        web["apps/web"]
        service["apps/service"]
        ai["apps/ai"]
        print["apps/print"]
    end

    subgraph packages["Shared Packages"]
        db["packages/db<br/>Prisma"]
        types["packages/types<br/>Zod schemas"]
        templates["packages/templates<br/>CV templates"]
        logger["packages/logger<br/>Pino + OpenTelemetry OTLP"]
        inngest_pkg["packages/inngest<br/>Event keys"]
    end

    web --> db
    web --> types
    web --> templates
    web --> logger
    web --> inngest_pkg

    ai --> db
    ai --> types
    ai --> logger
    ai --> inngest_pkg

    service --> types
    service --> logger

    print --> templates
    print --> logger
```

---

## Running Apps Locally

All apps can be started through pnpm workspace filters. The `.claude/launch.json` file defines dev server configurations for each app:

```bash
# Start a single app
pnpm --filter web run dev            # port 3000
pnpm --filter service run dev        # port 8000
pnpm --filter ai run dev             # port 4111
pnpm --filter print run dev          # port 3200

# Inngest dev server runs via Docker
docker compose up inngest            # port 8288
```

Each app directory contains detailed documentation about its internals, API surface, and configuration.

---

## App Documentation

- [Web App](./Web/) -- Dashboard, pages, components, and client-side architecture
- [Service App](./Service/) -- FastAPI endpoints, Celery tasks, and audio pipeline
- [AI App](./AI/) -- Mastra agents, workflows, and Inngest functions
- [Print App](./Print/) -- PDF generation, CV templates, and student reports
- [Admin App](./Admin/) -- Admin dashboard documentation

---

## Related Documentation

- [System Architecture](../Architecture/README.md) -- How apps communicate
- [Tech Stack](../Architecture/Tech%20stack.md) -- Technologies used by each app
