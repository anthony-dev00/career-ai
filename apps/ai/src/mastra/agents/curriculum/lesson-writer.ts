// apps/ai/src/mastra/agents/curriculum/lesson-writer.ts
import { Agent } from "@mastra/core/agent";
import { defaultMastraMemory } from "../../memory";
import { LESSON_WRITER_MODEL } from "../../lib/curriculum/constants";

export function createCurriculumLessonWriterAgent(
  tools?: Record<string, unknown>,
) {
  return new Agent({
    id: "curriculum-lesson-writer",
    name: "Curriculum Lesson Writer",
    model: LESSON_WRITER_MODEL,
    instructions: "You are a curriculum content writer for career readiness education.",
    tools: tools as never,
    memory: defaultMastraMemory,
  });
}

export const curriculumLessonWriterAgent =
  createCurriculumLessonWriterAgent();
