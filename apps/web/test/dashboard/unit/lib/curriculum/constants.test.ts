import { describe, expect, it } from "vitest";
import {
  TOOL_ROUTE_MAP,
  TOOL_RESULTS_ROUTE,
  TOOL_DISPLAY_NAMES,
} from "@/lib/curriculum/constants";

describe("curriculum tool constants — CV_BUILDER (THO-308)", () => {
  it("TOOL_ROUTE_MAP[CV_BUILDER] points to /cv-builder/new", () => {
    expect(TOOL_ROUTE_MAP.CV_BUILDER).toBe("/cv-builder/new");
  });

  it("TOOL_RESULTS_ROUTE[CV_BUILDER] points to /cv-builder/history", () => {
    expect(TOOL_RESULTS_ROUTE.CV_BUILDER).toBe("/cv-builder/history");
  });

  it("TOOL_DISPLAY_NAMES[CV_BUILDER] is 'Resume Builder'", () => {
    expect(TOOL_DISPLAY_NAMES.CV_BUILDER).toBe("Resume Builder");
  });

  it("CV_ANALYSIS values are preserved (D-02)", () => {
    expect(TOOL_ROUTE_MAP.CV_ANALYSIS).toBe("/cv/new");
    expect(TOOL_DISPLAY_NAMES.CV_ANALYSIS).toBe("Resume Analysis");
  });
});
