/**
 * Determines whether a class week is fully complete based on lessons, quiz attempts, and test pass status.
 *
 * @returns `true` if all required lessons are completed, any present quiz has at least one attempt, and any present test is passed; `false` otherwise.
 */
export function isClassWeekFullyComplete(params: {
  lessonCount: number;
  lessonsCompleted: number;
  hasQuiz: boolean;
  quizAttemptCount: number;
  hasTest: boolean;
  testPassed: boolean;
}): boolean {
  if (params.lessonsCompleted < params.lessonCount) return false;
  if (params.hasQuiz && params.quizAttemptCount < 1) return false;
  if (params.hasTest && !params.testPassed) return false;
  return true;
}

/**
 * Compute week pacing progress as an integer percentage between 0 and 100.
 *
 * Treats each lesson as one step and adds one step each for an optional quiz and an optional test.
 * Lessons completed are capped at `lessonCount`. A quiz step is counted as done when `quizAttemptCount > 0`.
 * A test step is counted as done when `testPassed` is `true`. If there are no steps (total is 0), the function returns 100.
 *
 * @param lessonCount - Total number of lessons in the week
 * @param lessonsCompleted - Number of lessons completed (will be capped at `lessonCount`)
 * @param hasQuiz - Whether the week includes a quiz (adds one step when `true`)
 * @param quizAttemptCount - Number of quiz attempts; the quiz step is counted as done when this is greater than 0
 * @param hasTest - Whether the week includes a test (adds one step when `true`)
 * @param testPassed - Whether the test has been passed; the test step is counted as done when `true`
 * @returns An integer between 0 and 100 representing the rounded percent of completed steps for the week
 */
export function weekPacingProgressPercent(params: {
  lessonCount: number;
  lessonsCompleted: number;
  hasQuiz: boolean;
  quizAttemptCount: number;
  hasTest: boolean;
  testPassed: boolean;
}): number {
  const quizStep = params.hasQuiz ? 1 : 0;
  const testStep = params.hasTest ? 1 : 0;
  const total =
    params.lessonCount + quizStep + testStep;
  if (total === 0) return 100;
  let done = Math.min(params.lessonsCompleted, params.lessonCount);
  if (params.hasQuiz && params.quizAttemptCount > 0) done += 1;
  if (params.hasTest && params.testPassed) done += 1;
  return Math.round((done / total) * 100);
}

/**
 * Determine whether a week is past its due date and not yet complete.
 *
 * @param dueDate - The week's due date, or `null` if no due date is set
 * @param isComplete - Whether the week is already complete
 * @param now - Reference time to compare against `dueDate` (defaults to current time)
 * @returns `true` if `dueDate` is set, `isComplete` is `false`, and `now` is strictly after `dueDate`; `false` otherwise
 */
export function isWeekOverdue(
  dueDate: Date | null,
  isComplete: boolean,
  now: Date = new Date(),
): boolean {
  if (!dueDate || isComplete) return false;
  return now.getTime() > dueDate.getTime();
}
