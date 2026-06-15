import { describe, expect, it } from "vitest";
import { curriculumClassIdFromPathname } from "@/lib/student/student-path";

describe("curriculumClassIdFromPathname", () => {
  it("extracts class id from curriculum class URLs", () => {
    expect(curriculumClassIdFromPathname("/curriculum/classes/abc")).toBe("abc");
    expect(curriculumClassIdFromPathname("/curriculum/classes/abc/units")).toBe("abc");
    expect(curriculumClassIdFromPathname("/curriculum/classes/x/lessons/y")).toBe("x");
  });

  it("returns null when not under a class path", () => {
    expect(curriculumClassIdFromPathname("/dashboard")).toBeNull();
    expect(curriculumClassIdFromPathname("/curriculum")).toBeNull();
  });
});
