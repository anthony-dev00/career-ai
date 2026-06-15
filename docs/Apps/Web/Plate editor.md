# Plate Editor

Internal reference for integrating Plate into the web app without copying the full upstream documentation into the repository.

---

## Purpose

Use this document as the version-controlled source of truth for:

- the Plate packages currently approved for `apps/web`
- the local setup and install workflow
- the architectural boundaries for editor code in Next.js
- migration notes that matter to ThorneAI

This file should summarize Plate in ThorneAI terms and link back to the upstream docs for full API details.

## Upstream references

- [Plate documentation](https://platejs.org/)
- [Plate Next.js installation docs](https://next.platejs.org/docs/components/installation/next)
- [Plate npm organization](https://www.npmjs.com/search?q=%40platejs)

## Versioning approach

Do not vendor the full Plate docs site into this repository.

Instead:

1. Pin the packages used by `apps/web` in `apps/web/package.json`.
2. Record the install command and local integration notes here.
3. Add small repo-specific examples only when they reflect how ThorneAI actually uses Plate.
4. Update this document whenever the approved package set or architecture changes.

This keeps the docs reviewable in git while avoiding a noisy mirror of third-party docs.

## Approved package direction

Prefer the current Plate package family:

```bash
pnpm --filter web add platejs @platejs/basic-nodes @platejs/link @platejs/media
```

Avoid the deprecated legacy packages:

```bash
@udecode/plate
@udecode/plate-heading
@udecode/plate-list
@udecode/plate-basic-marks
@udecode/plate-link
@udecode/plate-media
@udecode/plate-paragraph
@udecode/plate-break
```

Those legacy packages install, but they emit deprecation warnings and should not be the starting point for new work in this repo.

## Recommended local documentation structure

When the integration grows beyond a single page, expand this section into a small folder:

```text
docs/plate/
  README.md
  Install and upgrades.md
  Architecture.md
  Snippets.md
```

Suggested responsibilities:

- `README.md`: what Plate is used for in ThorneAI
- `Install and upgrades.md`: exact package commands, migration steps, build notes
- `Architecture.md`: component boundaries, data flow, client/server split
- `Snippets.md`: minimal examples that match the repo's real integration

## Next.js integration guidance

Plate should live behind client component boundaries in `apps/web`.

Recommended shape:

```text
apps/web/src/components/editor/
  plate-editor.tsx
  plate-toolbar.tsx
  plate-plugins.ts
  plate-types.ts
```

Guidelines:

- keep the editor entrypoint in a `"use client"` component
- keep plugin registration centralized
- pass serialized content into server components, but render/editor state should stay client-side
- avoid scattering plugin setup across multiple feature routes

## Documentation update checklist

Update this doc when:

- Plate package names or versions change
- the editor wrapper moves to a new folder
- new plugin groups become part of the supported editor surface
- editor serialization or persistence changes

Do not update this doc for small style-only refactors.

## Initial rollout checklist

1. Install the approved Plate packages in `apps/web`.
2. Add a dedicated editor wrapper under `src/components`.
3. Keep a minimal local example in repo docs once the first real editor lands.
4. Link any editor persistence or content model decisions from the relevant feature docs.
