# Code patterns

Where to put new code and the conventions to follow.

---

## Table of Contents

- [Monorepo-Wide](#monorepo-wide)
  - [TypeScript strictness](#typescript-strictness)
  - [Path aliases](#path-aliases)
  - [Shared packages](#shared-packages)
  - [Design system compliance](#design-system-compliance)
- [`apps/web` — Next.js Fullstack](#appsweb--nextjs-fullstack)
  - [File structure](#file-structure)
  - [File organization](#file-organization)
  - [Component architecture](#component-architecture)
  - [Data fetching](#data-fetching)
  - [Query keys & API constants](#query-keys--api-constants)
  - [Forms](#forms)
  - [Route handlers](#route-handlers)
  - [Error handling](#error-handling)
  - [State management](#state-management)
  - [Constants & hardcoded values](#constants--hardcoded-values)
  - [Barrel exports](#barrel-exports)
  - [Loading & error boundaries](#loading--error-boundaries)
  - [Testing](#testing)
  - [Accessibility](#accessibility)
  - [Quick reference checklist](#quick-reference-checklist)
- [`apps/service` — Python Backend](#appsservice--python-backend)
  - [Router pattern](#router-pattern)
  - [Test pattern](#test-pattern)

---

## Monorepo-Wide

### TypeScript strictness

The project enforces strict TypeScript across all workspaces:

```json
{
  "compilerOptions": {
    "strict": true,
    "target": "ES2022"
  }
}
```

**ESLint rules** (apps/web):

| Rule | Setting | Meaning |
| --- | --- | --- |
| `@typescript-eslint/no-explicit-any` | `error` | No `any` types — ever |
| `@typescript-eslint/no-unused-vars` | `error` | Unused vars forbidden (prefix with `_` to ignore) |
| `react/no-unescaped-entities` | `error` | Use `&apos;` not `'` in JSX |
| `prefer-const` | `error` | Use `const` unless you reassign |

### Path aliases

Defined in root `tsconfig.json` and available across the monorepo:

| Alias | Resolves to | Example |
| --- | --- | --- |
| `@/*` | `apps/web/src/*` | `import { Button } from "@/components/ui/button"` |
| `@thorneai/db/*` | `packages/db/src/*` | `import { prisma } from "@thorneai/db"` |
| `@thorneai/types/*` | `packages/types/src/*` | `import type { CVAnalysis } from "@thorneai/types"` |
| `@thorneai/logger/*` | `packages/logger/src/*` | `import { createLogger } from "@thorneai/logger"` |
| `@thorneai/utils/*` | `packages/utils/*` | Shared utility functions |
| `@thorneai/schemas/*` | `packages/schemas/*` | Shared Zod schemas |
| `@thorneai/ai/*` | `apps/ai/src/*` | AI app internal imports |

### Shared packages

When adding code that's used by multiple apps, put it in the right package:

| Need | Package | Example |
| --- | --- | --- |
| New database model | `packages/db` | Add to `prisma/schema.prisma` |
| New TypeScript type | `packages/types` | Add to appropriate module |
| New CV template | `packages/templates` | Add under `cv/` with schema + meta |
| Logging changes | `packages/logger` | Modify `createLogger.ts` |
| New Inngest event key | `packages/inngest` | Update `.env` and config |

### Design system compliance

All UI work must follow the [Design System](../Rules/Design%20System.md). Quick reference:

| Do | Don't |
| --- | --- |
| `bg-primary` / `text-primary` | `bg-[#1e3a8a]` / `text-blue-800` |
| `text-foreground` | `text-slate-900` |
| `text-muted-foreground` | `text-slate-500` / `text-gray-500` |
| `bg-secondary/30` | `bg-slate-100` |
| lucide-react icons | Emoji icons |
| `rounded-xl border border-border bg-white shadow-sm` | Custom card styles |
| recharts with dynamic imports | Static chart imports |

---

## `apps/web` — Next.js Fullstack

### File structure

```text
apps/web/src/
├── app/                          ← Routes (App Router)
│   ├── (dashboard)/              ← Protected user pages
│   │   └── <feature>/            ← Feature route group
│   │       ├── overview/page.tsx
│   │       ├── new/page.tsx
│   │       ├── history/page.tsx
│   │       └── [id]/page.tsx
│   ├── (public)/                 ← Unauthenticated pages
│   ├── admin/                    ← Admin pages
│   └── api/                      ← API routes
│       └── <domain>/route.ts
├── components/                   ← React components
│   ├── <feature>/                ← Feature-specific components
│   ├── ui/                       ← shadcn/ui primitives
│   └── charts/                   ← Recharts wrappers
├── lib/                          ← Business logic
│   ├── <domain>/                 ← Domain-specific logic
│   ├── server/                   ← Server-only utilities
│   └── auth/                     ← Auth helpers
└── hooks/                        ← Custom React hooks
```

**Rule of thumb:** If you're adding a new feature, create directories in three places:
1. `app/(dashboard)/<feature>/` — pages
2. `components/<feature>/` — UI components
3. `lib/<feature>/` — business logic

### File organization

#### One concern per file

A file should contain **one thing**: a component, a hook, a set of types, a set of constants, or a utility function. Do not mix these in the same file.

```text
# Bad - everything in one file
components/speech/SpeechSetupView.tsx
  ├── type TokenPayload = { ... }
  ├── const MAX_DURATION = 300
  ├── function buildWordKey() { ... }
  ├── function SpeechTimer() { ... }       ← subcomponent
  └── function SpeechSetupView() { ... }   ← main component

# Good - separated by concern
components/speech/setup/
  ├── SpeechSetupView.tsx        ← main component only
  ├── SpeechTimer.tsx            ← subcomponent
  ├── types.ts                   ← TokenPayload, etc.
  ├── constants.ts               ← MAX_DURATION, etc.
  └── utils.ts                   ← buildWordKey, etc.
```

**When to split**: if a file exceeds ~300 lines, it almost certainly mixes concerns. Extract types, constants, utilities, and subcomponents into sibling files or a subfolder.

#### Subfolders for complex components

When a component has subcomponents, hooks, or utilities specific to it, create a subfolder:

```text
components/simulation/scenes/
  └── InteractionScene/
      ├── InteractionScene.tsx       ← main component
      ├── components/
      │   ├── CallEnd.tsx
      │   ├── Preview.tsx
      │   └── ScoreOverlay.tsx
      ├── hooks/
      │   └── useInteractionRoom.ts
      ├── types.ts
      └── constants.ts
```

**Rule**: if a component has 2+ subcomponents or 1+ dedicated hooks, it gets its own folder.

#### Feature module structure

```text
# Within components/<feature>/:
components/<feature>/
  ├── <SubFeatureA>/               ← subfolder per complex component
  │   ├── SubFeatureA.tsx
  │   ├── components/
  │   ├── hooks/
  │   └── types.ts
  ├── <SubFeatureB>.tsx            ← simple component, no subfolder needed
  ├── constants.ts                 ← feature-wide constants
  ├── types.ts                     ← feature-wide types
  └── index.ts                     ← barrel export

# Within lib/<feature>/:
lib/<feature>/
  ├── constants.ts     ← feature-wide constants (limits, defaults, labels)
  ├── keys.ts          ← query key factory
  ├── api.ts           ← API endpoint constants + fetch functions
  ├── types.ts         ← feature-wide types
  └── ...
```

### Component architecture

#### Server/client split

Pages (`page.tsx`) should be server components. Delegate interactive UI to a `*Client.tsx` component:

```tsx
// app/(dashboard)/speech/coach/page.tsx  (server)
import { getUser } from "@/utils/auth";
import { SpeechSetupClient } from "@/components/speech/setup/SpeechSetupClient";

export default async function SpeechCoachPage() {
  const { userId, session } = await getUser();
  const topics = await getTopics(session!.user!.organizationId!);

  return <SpeechSetupClient topics={topics} userId={userId!} />;
}
```

```tsx
// components/speech/setup/SpeechSetupClient.tsx  (client)
"use client";

export function SpeechSetupClient({ topics, userId }: Props) {
  // interactive logic here
}
```

**Never** put `"use client"` directly in a `page.tsx`. This prevents server-side data fetching and forces the entire page to render client-side.

#### Named exports only

Use named exports for all components, hooks, and utilities. No default exports except for Next.js pages (`page.tsx`, `layout.tsx`, `loading.tsx`, `error.tsx`).

```tsx
// Good
export function SpeechTimer({ duration }: SpeechTimerProps) { ... }

// Bad
export default function SpeechTimer({ duration }: SpeechTimerProps) { ... }
```

#### Props interface above the component

Define the props interface directly above the component it serves. Keep it in the same file unless shared across multiple components — then move it to `types.ts`.

```tsx
interface SpeechTimerProps {
  duration: number;
  onComplete: () => void;
}

export function SpeechTimer({ duration, onComplete }: SpeechTimerProps) { ... }
```

### Data fetching

#### TanStack Query for all client-side fetching

All client-side data fetching **must** use TanStack Query (`useQuery` / `useMutation`). Do not use `useEffect` + `fetch()` for data fetching.

Extract `queryFn` into its own file so component files stay focused on rendering. Query keys must be defined as constants (see [Query Keys](#query-keys--api-constants)).

```tsx
// Bad - raw fetch in useEffect
const [data, setData] = useState(null);
useEffect(() => {
  fetch("/api/speech/sessions").then(r => r.json()).then(setData);
}, []);

// Bad - inline queryFn in component
const { data } = useQuery({
  queryKey: speechKeys.sessions.list(),
  queryFn: async () => {
    const res = await fetch("/api/speech/sessions");
    if (!res.ok) throw new Error("Failed to fetch sessions");
    return (await res.json()).data;
  },
});

// Good - queryFn extracted to lib/<feature>/api.ts
// lib/speech/api.ts
export async function fetchSessions() {
  const res = await fetch(ENDPOINTS.sessions);
  if (!res.ok) throw new Error("Failed to fetch sessions");
  return (await res.json()).data;
}

// Component file
import { speechKeys } from "@/lib/speech/keys";
import { fetchSessions } from "@/lib/speech/api";

const { data } = useQuery({
  queryKey: speechKeys.sessions.list(),
  queryFn: fetchSessions,
});
```

**Why**: TanStack Query provides caching, deduplication, stale-while-revalidate, error/loading states, and retry logic out of the box. Raw `useEffect` + `fetch` reimplements all of this poorly. Extracting `queryFn` keeps components thin and makes fetch logic reusable and testable.

#### Mutations with cache invalidation

Use `useMutation` for all write operations. Extract `mutationFn` into its own file to tuck away business logic — the component should only handle UI concerns (toast, navigation, cache invalidation).

```tsx
// lib/curriculum/api.ts  — business logic lives here
export async function removeStudent(classId: string, studentId: string) {
  const res = await fetch(ENDPOINTS.students.remove(classId, studentId), {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to remove student");
}

// Component file — only UI concerns
import { removeStudent } from "@/lib/curriculum/api";
import { curriculumKeys } from "@/lib/curriculum/keys";

const removeMutation = useMutation({
  mutationFn: (studentId: string) => removeStudent(classId, studentId),
  onSuccess: () => {
    queryClient.invalidateQueries({ queryKey: curriculumKeys.classes.students(classId) });
    toast.success("Student removed");
  },
  onError: () => {
    toast.error("Failed to remove student");
  },
});
```

#### QueryClientProvider at root

A single `QueryClientProvider` should wrap the app at the root layout level. Feature-specific providers should not create their own `QueryClient` — they should consume the root one.

#### Server-side data as initialData

When a server component fetches data and passes it to a client component, use `initialData` to hydrate the query cache:

```tsx
// Server component
const students = await getStudents(classId);
return <StudentsClient classId={classId} initialStudents={students} />;

// Client component
const { data: students } = useQuery({
  queryKey: curriculumKeys.classes.students(classId),
  queryFn: () => fetchStudents(classId),
  initialData: initialStudents,
  staleTime: 30_000,
});
```

### Query keys & API constants

#### Query key factory per feature

Define query keys as a factory object in a dedicated `keys.ts` file per feature. This prevents typos, enables type-safe invalidation, and keeps keys in one place:

```tsx
// lib/speech/keys.ts
export const speechKeys = {
  all: ["speech"] as const,
  sessions: {
    all: () => [...speechKeys.all, "sessions"] as const,
    list: () => [...speechKeys.sessions.all(), "list"] as const,
    detail: (id: string) => [...speechKeys.sessions.all(), id] as const,
  },
  analysis: {
    all: () => [...speechKeys.all, "analysis"] as const,
    detail: (sessionId: string) => [...speechKeys.analysis.all(), sessionId] as const,
  },
} as const;
```

Usage:

```tsx
// Fetching
useQuery({ queryKey: speechKeys.sessions.detail(id), ... });

// Invalidating all sessions
queryClient.invalidateQueries({ queryKey: speechKeys.sessions.all() });
```

Reference the existing admin implementation at `lib/admin/api/query-keys.ts` as the pattern to follow.

#### API endpoint constants per feature

Define API endpoints as constants. Never hardcode URL strings in component or hook files:

```tsx
// lib/speech/api.ts
const ENDPOINTS = {
  sessions: "/api/speech/sessions",
  session: (id: string) => `/api/speech/sessions/${id}`,
  transcript: "/api/speech/transcript",
  analysis: (id: string) => `/api/speech/sessions/${id}/analysis`,
} as const;

// Usage in query functions
export async function fetchSessions() {
  const res = await fetch(ENDPOINTS.sessions);
  if (!res.ok) throw new Error("Failed to fetch sessions");
  return (await res.json()).data;
}
```

### Forms

Use `@tanstack/react-form` with Zod validators for all forms:

```tsx
import { useForm } from "@tanstack/react-form";
import { z } from "zod";

const schema = z.object({
  name: z.string().min(1, "Name is required"),
  email: z.string().email("Invalid email"),
});

export function InviteForm({ onSuccess }: InviteFormProps) {
  const form = useForm({
    defaultValues: { name: "", email: "" },
    validators: { onSubmit: schema },
    onSubmit: async ({ value }) => {
      const res = await fetch("/api/invites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(value),
      });
      if (!res.ok) throw new Error("Failed to send invite");
      onSuccess();
    },
  });

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        form.handleSubmit();
      }}
    >
      <form.Field name="name">
        {(field) => <Input value={field.state.value} onChange={(e) => field.handleChange(e.target.value)} />}
      </form.Field>
      {/* ... */}
    </form>
  );
}
```

Do not introduce `react-hook-form` in new code. Existing `react-hook-form` usage should be migrated when those files are touched.

### Route handlers

Every API route handler must follow this pattern:

```tsx
// app/api/<domain>/<action>/route.ts
import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/utils/auth";
import { apiErrorResponse } from "@/lib/server/api-errors";
import { z } from "zod";

const bodySchema = z.object({
  title: z.string().min(1),
  duration: z.number().positive(),
});

export async function POST(req: NextRequest) {
  try {
    const { userId, session } = await getUser();
    if (!userId || !session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await req.json().catch(() => ({}));
    const result = bodySchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        { error: "Validation failed", details: result.error.flatten() },
        { status: 400 },
      );
    }

    const data = await doSomething(result.data);
    return NextResponse.json({ data });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Something went wrong.",
      logTag: "[domain/action]",
    });
  }
}
```

**Non-negotiable rules**:
1. Auth via `getUser()` from `@/utils/auth` — the standard auth helper for route handlers
2. Input validation with Zod — always `safeParse`, never trust raw input
3. Domain/unhandled errors via `apiErrorResponse()` — auth guards (401) and validation failures (400) may return inline, but all other errors must go through the centralized handler
4. Success responses wrapped in `{ data: ... }`
5. Error responses wrapped in `{ error: ... }` (optionally with `details` or `code`)
6. Handle edge cases — invalid IDs, missing resources, duplicate submissions, boundary values
7. **Prisma queries** — use `select` when you know exactly which fields are needed to minimize data transfer. Use `include` when you need all fields of the main model and just want to pull in relations

### Error handling

#### Centralized error responses

All route handlers must use `apiErrorResponse()` from `@/lib/server/api-errors`. Do not manually catch and format errors inline:

```tsx
// Bad - manual error handling
catch (error) {
  if (error instanceof RateLimitError) {
    return NextResponse.json({ error: error.message }, { status: 429 });
  }
  if (error instanceof ContractExpiredError) {
    return NextResponse.json({ error: error.message }, { status: 403 });
  }
  return NextResponse.json({ error: "Internal error" }, { status: 500 });
}

// Good - centralized handler
catch (error) {
  return apiErrorResponse(error, {
    fallbackMessage: "Failed to create session.",
    logTag: "[speech/sessions]",
  });
}
```

#### Client-side error handling

Use TanStack Query's built-in error states and `onError` callbacks. Display errors via `sonner` toasts. Do not introduce `react-hot-toast` in new code — existing usage should be migrated to `sonner` when those files are touched.

```tsx
const { data, error, isError } = useQuery({ ... });

// For mutations
const mutation = useMutation({
  mutationFn: async () => { ... },
  onError: (error) => {
    toast.error(error.message || "Something went wrong");
  },
});
```

#### Error boundaries

Add `error.tsx` files at key route group levels:

```text
app/
  ├── error.tsx                        ← root fallback
  ├── (dashboard)/
  │   ├── error.tsx                    ← dashboard-wide fallback
  │   └── speech/[id]/error.tsx        ← feature-specific (if needed)
  └── admin/
      └── error.tsx                    ← admin fallback
```

### State management

```text
Is the data from an API / server?
  → Yes → TanStack Query (useQuery / useMutation)

Is the state purely client-side and shared across multiple components?
  → Yes → Zustand store

Is the state local to one component?
  → Yes → useState / useReducer
```

**Do not use**:
- `jotai` — unused in the codebase, will be removed from dependencies
- Raw `useEffect` + `fetch` for data fetching
- React Context for data that should be in TanStack Query

**Zustand** is reserved for purely client-side global state (e.g., accessibility preferences, sidebar state). Not for server data.

### Constants & hardcoded values

Any string, number, or configuration value used in more than one place must be extracted to a constants file:

```tsx
// Bad - hardcoded across files
fetch("/api/speech/sessions");          // in CurriculumQuickLaunch.tsx
fetch("/api/speech/sessions");          // in SpeechSetupView.tsx
toast.error("Token service is rate-limited. Please retry shortly.");  // in useCredits.ts
toast.error("Speech service is rate-limited. Please retry shortly."); // in api.ts

// Good - centralized constants
// lib/speech/constants.ts
export const SPEECH_LIMITS = {
  MAX_TRANSCRIPT_VERSIONS: 5,
  AUTO_SUBMIT_MAX_DURATION_SECONDS: 300,
} as const;

// lib/speech/api.ts
const ENDPOINTS = {
  sessions: "/api/speech/sessions",
  // ...
} as const;
```

**Before defining a new constant**, check if it already exists in the feature's `constants.ts` or in `@thorneai/types`. Import the existing one.

### Barrel exports

Each `components/<feature>/` directory should have an `index.ts` that exports its public API:

```tsx
// components/speech/index.ts
export { SpeechSetupClient } from "./setup/SpeechSetupClient";
export { SpeechSessionWorkspace } from "./session/SpeechSessionWorkspace";
export { SpeechAnalysisReport } from "./session/results/SpeechAnalysisReport";
```

**Rules**:
- Only export components intended for use **outside** the feature directory
- Internal subcomponents (used only within the feature) should not be in the barrel
- One barrel per feature directory, not per subfolder
- `lib/<feature>/` directories should also have a barrel if they export 3+ public functions

**Import convention**:

```tsx
// Good - barrel import for cross-feature usage
import { SpeechSetupClient } from "@/components/speech";

// Good - direct import within the same feature
import { SpeechTimer } from "./SpeechTimer";

// Bad - reaching into a feature's internals from outside
import { SpeechTimer } from "@/components/speech/setup/SpeechTimer";
```

### Loading & error boundaries

Every route group that fetches data server-side should have a `loading.tsx` with appropriate skeleton UI:

```text
app/(dashboard)/
  ├── loading.tsx                ← dashboard-wide loading
  ├── speech/
  │   ├── loading.tsx            ← speech loading
  │   └── [id]/loading.tsx       ← session loading
  ├── simulations/
  │   └── loading.tsx
  └── curriculum/
      └── loading.tsx
```

Use Suspense for partial loading when a page has independent data sections:

```tsx
export default async function DashboardPage() {
  return (
    <div>
      <h1>Dashboard</h1>
      <Suspense fallback={<StatsSkeleton />}>
        <StatsSection />
      </Suspense>
      <Suspense fallback={<ActivitySkeleton />}>
        <RecentActivity />
      </Suspense>
    </div>
  );
}
```

### Testing

Tests mirror the source structure under `test/`:

```text
test/
  └── <feature>/
      ├── unit/
      │   ├── lib/          ← tests for lib/<feature>/ functions
      │   └── api/          ← tests for route handlers
      ├── integration/
      │   └── *.test.ts     ← integration tests (cross-module, database, etc.)
      └── e2e/
          └── *.spec.ts     ← Playwright e2e tests
```

Every utility function in `lib/` or `utils/` must have a corresponding unit test. No exceptions.

| Code type | Required? | Framework |
|-----------|-----------|-----------|
| Utility functions (`lib/`, `utils/`) | **Always** | Vitest |
| Route handlers (`app/api/`) | **Always** | Vitest |
| Custom hooks (`hooks/`) | When logic is non-trivial | Vitest + Testing Library |
| Components | For complex interactions | Vitest + Testing Library |
| User flows | For critical paths | Playwright |

### Accessibility

Target **WCAG 2.1 AA** compliance across all user-facing components.

- **Semantic HTML first** — use native elements (`<button>`, `<nav>`, `<dialog>`, `<table>`) before reaching for ARIA roles
- **ARIA labelling** — add `aria-label` to icon-only buttons and interactive elements without visible text. Use `aria-describedby` to link error messages and help text to their inputs
- **Live regions** — use `aria-live` for dynamically updated content (loading states, toast notifications, real-time feedback)
- **Keyboard navigation** — all interactive elements must be reachable and operable via keyboard. Never remove visible focus indicators
- **Focus management** — trap focus inside modals/dialogs, restore focus to the trigger on close, and manage focus on client-side route changes
- **Forms** — associate every input with a `<label>`. Mark required fields with `aria-required`. Surface validation errors with `aria-describedby`
- **Color contrast** — meet AA contrast ratios: 4.5:1 for normal text, 3:1 for large text and UI components
- **Images** — provide meaningful `alt` text on informative images. Use empty `alt=""` on decorative images so screen readers skip them

### Quick reference checklist

Use this when writing or reviewing `apps/web` code:

- [ ] One concern per file (no mixed types + constants + components)
- [ ] Complex components have their own subfolder with `components/`, `hooks/`, `types.ts`
- [ ] `page.tsx` is a server component; interactive logic is in `*Client.tsx`
- [ ] All client data fetching uses `useQuery` / `useMutation` (no `useEffect` + `fetch`)
- [ ] `queryFn` / `mutationFn` extracted to `lib/<feature>/api.ts`, not inline in components
- [ ] Query keys use the feature's key factory (`keys.ts`), not inline arrays
- [ ] API endpoints are defined as constants, not hardcoded strings
- [ ] Forms use `@tanstack/react-form` with Zod validators
- [ ] Route handlers use `getUser()` + `apiErrorResponse()` + Zod
- [ ] Responses follow `{ data }` / `{ error }` envelope
- [ ] Utility functions have unit tests
- [ ] Integration tests are in `test/<feature>/integration/`
- [ ] No hardcoded strings repeated across files — extract to `constants.ts`
- [ ] Feature directories have barrel exports (`index.ts`)
- [ ] No `any` types
- [ ] No unused dependencies imported

---

## `apps/service` — Python Backend

### Router pattern

```python
# apps/service/app/routes/<domain>.py
from fastapi import APIRouter, Depends, HTTPException
from app.middleware.auth import verify_token

router = APIRouter(prefix="/<domain>", tags=["<domain>"])

@router.post("/sessions")
async def create_session(
    request: CreateSessionRequest,
    session: dict = Depends(verify_token),
):
    """Create a new session."""
    # ... business logic ...
    return {"id": session_id, "status": "created"}
```

Key conventions:
- Type hints on all function signatures
- Pydantic models for request/response validation
- `async def` for all route handlers
- Dependency injection for auth via `Depends(verify_token)`
- Structured logging via the logger, never `print()`

### Test pattern

```python
# apps/service/test/lib/<domain>/test_feature.py
import pytest

@pytest.mark.asyncio
async def test_feature_does_something(monkeypatch):
    monkeypatch.setenv("OPENAI_FAKE", "1")
    # ... arrange, act, assert ...
    assert result.status == "completed"
```
