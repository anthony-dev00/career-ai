/**
 * Build URLSearchParams containing curriculum navigation context (class, lesson, and optional returnTo), writing both canonical keys and legacy aliases.
 *
 * @returns A URLSearchParams with `curriculumClassId` and `classId` set when `classId` is provided, `curriculumLessonId` and `fromLesson` set when `lessonId` is provided, and `returnTo` set when `returnTo` is provided.
 */
export function buildCurriculumCvParams(opts: {
  classId?: string | null;
  lessonId?: string | null;
  returnTo?: string | null;
}): URLSearchParams {
  const params = new URLSearchParams();
  if (opts.classId) {
    params.set("curriculumClassId", opts.classId);
    params.set("classId", opts.classId);
  }
  if (opts.lessonId) {
    params.set("curriculumLessonId", opts.lessonId);
    params.set("fromLesson", opts.lessonId);
  }
  if (opts.returnTo) {
    params.set("returnTo", opts.returnTo);
  }
  return params;
}
