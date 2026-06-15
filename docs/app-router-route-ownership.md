# App Router Route Ownership

This document records the current route-ownership split for the student tool flows in `apps/web/src/app/(dashboard)`.

## Speech Coach

- Canonical setup entrypoint: `/speech/coach`
- Shared speech navigation is owned by `speech/layout.tsx`
- Live session routes remain:
  - `/speech/[id]`
  - `/speech/[id]/results`
- Curriculum/tool launches should target `/speech/coach`, not `/speech/new`

## CV

CV now uses an App Router route group so setup pages and live workspaces do not share the same layout chrome.

- Setup/analytics group:
  - `/cv/new`
  - `/cv/overview`
  - `/cv/history`
  - `/cv/templates`
- Live workspace routes:
  - `/cv/[id]`
  - `/cv/[id]/builder`
  - `/cv/[id]/results`

Implementation detail:
- The setup layout lives under `cv/(setup)/layout.tsx`
- The public URL path remains unchanged because route groups are pathless

## Interview

Interview also uses a setup route group so setup and analytics pages do not wrap live sessions.

- Setup/analytics group:
  - `/interview/new`
  - `/interview/overview`
  - `/interview/history`
- Live session routes:
  - `/interview/[id]`
  - `/interview/[id]/score`

Implementation detail:
- The setup layout lives under `interview/(setup)/layout.tsx`
- URLs remain unchanged because route groups do not affect the path

## Why This Split Exists

The old structure let setup layouts leak into live session/workspace routes. The route-group split keeps:

- setup pages on branded onboarding-style chrome
- live sessions on task-specific UI
- public URLs stable during the migration
