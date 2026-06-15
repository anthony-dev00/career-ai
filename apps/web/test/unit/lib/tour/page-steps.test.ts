import { describe, it, expect } from "vitest";

import {
  PAGE_TOUR_GROUPS,
  getTourGroupByPath,
  getTourGroupByStep,
} from "@/lib/tour/page-steps";
import { PAGE_TOUR_ATTRIBUTES } from "@/components/tour/page-tour-attributes";

describe("PAGE_TOUR_GROUPS", () => {
  it("has exactly 7 groups", () => {
    expect(PAGE_TOUR_GROUPS).toHaveLength(7);
  });

  it("has sequential step indices from 1 to 7", () => {
    const indices = PAGE_TOUR_GROUPS.map((g) => g.stepIndex).sort(
      (a, b) => a - b,
    );
    expect(indices).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("has unique page paths", () => {
    const paths = PAGE_TOUR_GROUPS.map((g) => g.page);
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("each group has at least 1 step", () => {
    for (const group of PAGE_TOUR_GROUPS) {
      expect(group.steps.length).toBeGreaterThanOrEqual(1);
    }
  });

  it("every step targets a real DOM element via a data-tour selector", () => {
    for (const group of PAGE_TOUR_GROUPS) {
      for (const step of group.steps) {
        // TourStep.element may be a string selector, an Element, or undefined.
        // Our config uses string selectors of the form `[data-tour="..."]`.
        expect(typeof step.element).toBe("string");
        expect(step.element as string).toMatch(/^\[data-tour="[^"]+"\]$/);
      }
    }
  });

  it("every data-tour selector has a matching attribute registry entry", () => {
    const allAttributes = Object.values(PAGE_TOUR_ATTRIBUTES).flat() as string[];
    for (const group of PAGE_TOUR_GROUPS) {
      for (const step of group.steps) {
        if (typeof step.element !== "string") continue;
        const match = step.element.match(/data-tour="([^"]+)"/);
        expect(match).not.toBeNull();
        if (match) {
          expect(allAttributes).toContain(match[1]);
        }
      }
    }
  });

  it("each group's page path is the route the wrapper will see (no redirect-only paths)", () => {
    // The bare `/curriculum`, `/simulations`, `/cv`, `/speech`, and
    // `/interview` routes all immediately `redirect(...)` to a sub-route,
    // so `usePathname()` would never observe them. Guarding against the
    // bare paths slipping back in here keeps the multi-page tour from
    // silently failing to start.
    const REDIRECT_ONLY = new Set([
      "/curriculum",
      "/simulations",
      "/cv",
      "/speech",
      "/interview",
    ]);
    for (const group of PAGE_TOUR_GROUPS) {
      expect(REDIRECT_ONLY.has(group.page)).toBe(false);
    }
  });
});

describe("getTourGroupByPath", () => {
  it("returns the dashboard group for /dashboard (step 1)", () => {
    const group = getTourGroupByPath("/dashboard");
    expect(group?.stepIndex).toBe(1);
  });

  it("returns the curriculum group for /curriculum/browse (step 2)", () => {
    const group = getTourGroupByPath("/curriculum/browse");
    expect(group?.stepIndex).toBe(2);
  });

  it("returns the interview group for /interview/new (step 3)", () => {
    const group = getTourGroupByPath("/interview/new");
    expect(group?.stepIndex).toBe(3);
  });

  it("returns the simulations group for /simulations/new (step 5)", () => {
    const group = getTourGroupByPath("/simulations/new");
    expect(group?.stepIndex).toBe(5);
  });

  it("returns the resume builder group for /cv-builder/new (step 7)", () => {
    const group = getTourGroupByPath("/cv-builder/new");
    expect(group?.stepIndex).toBe(7);
  });

  it("returns undefined for the removed employment services path", () => {
    expect(getTourGroupByPath("/employment-services")).toBeUndefined();
  });

  it("returns undefined for an unknown path", () => {
    expect(getTourGroupByPath("/unknown")).toBeUndefined();
  });

  it("returns undefined for a redirect-only legacy path", () => {
    // /curriculum redirects to /curriculum/browse; the wrapper never
    // sees the bare path, so the lookup must miss.
    expect(getTourGroupByPath("/curriculum")).toBeUndefined();
  });
});

describe("getTourGroupByStep", () => {
  it("returns the interview group for step 3", () => {
    const group = getTourGroupByStep(3);
    expect(group?.page).toBe("/interview/new");
  });

  it("returns the simulations group for step 5", () => {
    const group = getTourGroupByStep(5);
    expect(group?.page).toBe("/simulations/new");
  });

  it("returns the resume review group for step 6", () => {
    const group = getTourGroupByStep(6);
    expect(group?.page).toBe("/cv/new");
  });

  it("returns the resume builder group for step 7", () => {
    const group = getTourGroupByStep(7);
    expect(group?.page).toBe("/cv-builder/new");
  });

  it("returns undefined for step 0 (not started)", () => {
    expect(getTourGroupByStep(0)).toBeUndefined();
  });

  it("returns undefined for an out-of-range step", () => {
    expect(getTourGroupByStep(99)).toBeUndefined();
  });
});
