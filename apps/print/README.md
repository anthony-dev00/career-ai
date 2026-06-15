# @thorneai/print

Headless PDF generation service. Renders HTML templates to PDF using **Playwright** within a lightweight **Next.js 15** shell.

## Quick Start

```bash
# 1. From monorepo root — install all deps
pnpm install

# 2. Install Playwright browsers (one-time)
npx playwright install chromium

# 3. Copy env template
cp apps/print/.env.example apps/print/.env

# 4. Start the dev server
pnpm --filter print run dev   # → http://localhost:3200
```

## Prerequisites

| Dependency | Version | Install              |
| ---------- | ------- | -------------------- |
| Node.js    | >= 20   | `nvm install 20`     |
| pnpm       | >= 10   | `npm i -g pnpm`     |
| Chromium   | latest  | `npx playwright install chromium` |

Playwright downloads its own Chromium binary — no system browser install needed.

## How It Works

1. The web app or other services request a PDF export
2. This service renders React templates as HTML pages (Next.js routes)
3. Playwright captures the rendered page as a PDF via headless Chromium
4. The PDF is returned to the caller or uploaded to storage

## Scripts

```bash
pnpm --filter print run dev     # Dev server (port 3200)
pnpm --filter print run build   # Production build
pnpm --filter print run start   # Start production server (port 3200)

# Generate example PDFs for testing
pnpm --filter print run generate-example-pdfs
```

## Environment Variables

Only two env vars needed:

```bash
# Base URL for absolute links in PDFs (optional — defaults to request origin)
PRINT_APP_URL=http://localhost:3200

# JWT verification for protected print routes (must match web app secret)
THORNEAI_SECRET=replace_with_long_random_string
```

## Directory Structure

```
apps/print/
├── src/app/              # PDF rendering pages (Next.js routes)
├── scripts/
│   └── generate-example-pdfs.ts
└── package.json
```

## Used By

- **CV Analysis** — Export CV reports and rewrites
- **Other modules** — Any feature needing PDF export

## Tech Stack

| Layer      | Technology                       |
| ---------- | -------------------------------- |
| Framework  | Next.js 15                       |
| PDF Engine | Playwright (headless Chromium)   |
| Templates  | `@thorneai/templates` (shared)   |
| Types      | `@thorneai/types` (shared)       |

## Troubleshooting

| Problem                     | Solution                                       |
| --------------------------- | ---------------------------------------------- |
| Playwright browser missing  | Run `npx playwright install chromium`          |
| PDF rendering blank         | Check `PRINT_APP_URL` matches the running port |
| Auth errors on protected routes | Ensure `THORNEAI_SECRET` matches the web app |
