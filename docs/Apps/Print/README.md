# Print Service

PDF generation service that uses Playwright to render Next.js pages as print-ready documents. Intentionally minimal: no database, no Redis, no AI services.

---

## What It Does

The print app is a standalone Next.js 15 application that serves two purposes:

1. **CV PDF generation** -- Renders CV templates as A4 or Letter-sized PDFs for download.
2. **Admin student reports** -- Generates multi-section PDF reports with charts and analytics for organization admins.

The app acts as a headless rendering engine. It receives a render request, caches the document data in memory, serves the page to its own Playwright browser instance, captures the result as a PDF, and returns the file.

---

## API Endpoints

### `POST /api/pdf`

Generates a CV PDF.

- **Input:** JSON body with CV data, template ID, and page size (A4 or Letter).
- **Output:** PDF file as binary response.
- **Auth:** Validated via shared secret (`THORNEAI_SECRET`).

### `POST /api/preview`

Returns a preview URL for a rendered CV template. Used by the web app to show print previews without generating a full PDF.

- **Input:** JSON body with CV data and template ID.
- **Output:** JSON with a temporary preview URL.
- **Auth:** Validated via shared secret.

### `POST /api/admin/student-report/pdf`

Generates a student report PDF for organization admins.

- **Input:** JSON body with student data, analytics, and chart configurations.
- **Output:** PDF file as binary response.
- **Auth:** Bearer token authentication (admin-scoped).

---

## How It Works

```mermaid
sequenceDiagram
    participant Web as apps/web
    participant Print as apps/print
    participant Cache as In-Memory Cache
    participant PW as Playwright Browser

    Web->>Print: POST /api/pdf (CV data + template ID)
    Print->>Cache: Store document data with unique ID
    Print->>PW: Navigate to /cv/[id]
    PW->>Print: Request page
    Print->>Cache: Retrieve document data
    Print-->>PW: Render template with data
    PW-->>Print: Capture page as PDF
    Print-->>Web: Return PDF binary
    Print->>Cache: Evict cached data
```

1. The web app sends a POST request with the document data and configuration.
2. The print app caches the data in memory under a unique ID.
3. Playwright navigates to the internal render route (e.g., `/cv/[id]`).
4. The Next.js page retrieves the cached data and renders the template.
5. Playwright captures the fully-rendered page as a PDF.
6. The PDF is returned to the caller and the cache entry is evicted.

---

## CV Template System

CV templates are defined in `packages/templates` and shared between the web app (for interactive editing) and the print app (for PDF output). Templates are rendered via a dynamic route at `/cv/[id]`.

- **Supported page sizes:** A4 (210mm x 297mm) and US Letter (8.5in x 11in).
- **Template rendering:** Each template is a React component that receives structured CV data as props.
- **Print styles:** Templates include print-specific CSS to control page breaks, margins, and bleed.

---

## Student Reports

Student reports are multi-section PDFs generated for organization admins. They include:

- Student profile and summary statistics
- Performance charts: `LineTrendChart`, `GroupedBarChart`, `ModuleEngagementChart`, and others
- Per-module breakdowns with scores and completion data
- Aggregated insights and recommendations

Student report generation requires a valid admin bearer token. The token is validated against the `THORNEAI_SECRET` environment variable.

---

## Environment Variables

| Variable | Required | Description |
|---|---|---|
| `PRINT_APP_URL` | Yes | The URL where this print app is running (e.g., `http://localhost:3200`) |
| `THORNEAI_SECRET` | Yes | Shared secret for authenticating requests from the web app |
| `OTEL_EXPORTER_OTLP_ENDPOINT` | No | OTLP HTTP base URL (vendor-agnostic; e.g. `https://in-otel.logs.betterstack.com`) |
| `OTEL_EXPORTER_OTLP_HEADERS` | No | Auth headers (`Authorization=Bearer <token>`) |

The print app has no database connection, no Redis dependency, and no AI service integrations. This is intentional -- it is a pure rendering service.

---

## Related Documentation

- [Apps Overview](../README.md) -- All apps and their dependencies
- [System Architecture](../../Architecture/README.md) -- How the print app fits into the system
- [Tech Stack](../../Architecture/Tech%20stack.md) -- Playwright, Next.js, and other tools
