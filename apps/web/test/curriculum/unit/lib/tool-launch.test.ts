import { describe, expect, it } from "vitest";

import {
  appendLessonLaunchParams,
  buildSpeechLessonLaunchPayload,
  decodeToolLaunchContext,
  parseSpeechLaunchLessonContext,
} from "@/lib/curriculum/tool-launch";

describe("curriculum speech tool launch helpers", () => {
  it("builds the speech lesson launch contract with encoded context", () => {
    const { params, storedScript } = buildSpeechLessonLaunchPayload(
      {
        toolType: "SPEECH_COACH",
        careerCluster: "Business Management",
        jobRole: "Sales Associate",
        script: "Practice introduction",
      },
      {
        classId: "class-1",
        lessonId: "lesson-1",
        returnTo: "/curriculum/classes/class-1/lessons/lesson-1",
      },
    );

    expect(storedScript).toBeNull();
    expect(params.get("fromLesson")).toBe("true");
    expect(params.get("curriculumClassId")).toBe("class-1");
    expect(params.get("curriculumLessonId")).toBe("lesson-1");

    const context = decodeToolLaunchContext(params.get("context"));
    expect(context).toEqual({
      script: "Practice introduction",
      careerCluster: "Business Management",
      role: "Sales Associate",
    });
  });

  it("falls back to session storage when the speech script is too long", () => {
    const { params, storedScript } = buildSpeechLessonLaunchPayload(
      {
        toolType: "SPEECH_COACH",
        script: "x".repeat(1601),
      },
      {
        classId: "class-1",
        lessonId: "lesson-1",
        returnTo: "/curriculum/classes/class-1/lessons/lesson-1",
      },
    );

    expect(storedScript).toHaveLength(1601);
    expect(decodeToolLaunchContext(params.get("context"))?.script).toBeNull();
  });

  it("parses the encoded lesson launch context for speech pages", () => {
    const params = new URLSearchParams();
    appendLessonLaunchParams(params, {
      fromLesson: true,
      curriculumClassId: "class-1",
      curriculumLessonId: "lesson-1",
      returnTo: "/curriculum/classes/class-1/lessons/lesson-1",
    });
    params.set(
      "context",
      buildSpeechLessonLaunchPayload(
        {
          toolType: "SPEECH_COACH",
          careerCluster: "Arts",
          jobRole: "Presenter",
          script: "Pitch the product",
        },
        {
          classId: "class-1",
          lessonId: "lesson-1",
          returnTo: "/curriculum/classes/class-1/lessons/lesson-1",
        },
      ).params.get("context") ?? "",
    );

    expect(parseSpeechLaunchLessonContext(params)).toEqual({
      fromLesson: true,
      curriculumClassId: "class-1",
      curriculumLessonId: "lesson-1",
      returnTo: "/curriculum/classes/class-1/lessons/lesson-1",
      script: "Pitch the product",
      careerCluster: "Arts",
      role: "Presenter",
    });
  });
});
