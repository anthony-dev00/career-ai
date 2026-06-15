/**
 * Source-of-truth registry for every `data-tour="..."` attribute used by
 * the multi-page Driver.js tour. Page step configs in
 * `apps/web/src/lib/tour/pages/*-steps.ts` reference these names via CSS
 * attribute selectors (e.g. `[data-tour="curriculum-header"]`), and the
 * actual JSX in each feature page must mark the corresponding element
 * with the same `data-tour="..."` value.
 *
 * Keeping this list flat-and-typed lets us add a guard test (see
 * `apps/web/test/unit/lib/tour/page-steps.test.ts`) that fails CI if a
 * step config references an attribute that is not declared here.
 */
export const PAGE_TOUR_ATTRIBUTES = {
  dashboard: ["sidebar", "header", "metric-cards", "cta-start-journey"],
  curriculum: ["curriculum-header", "curriculum-cards"],
  simulations: ["simulations-header", "simulation-list"],
  cv: ["cv-header", "cv-templates"],
  cvBuilder: ["cv-builder-header", "cv-builder-canvas"],
  speech: ["speech-header", "speech-recorder"],
  interview: ["interview-header", "interview-start"],
} as const;

export type PageTourAttributeGroup = keyof typeof PAGE_TOUR_ATTRIBUTES;
export type PageTourAttribute =
  (typeof PAGE_TOUR_ATTRIBUTES)[PageTourAttributeGroup][number];
