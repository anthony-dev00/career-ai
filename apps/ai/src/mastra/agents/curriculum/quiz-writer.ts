import { Agent } from "@mastra/core/agent";
import { defaultMastraMemory } from "../../memory";
import { LESSON_WRITER_MODEL } from "../../lib/curriculum/constants";

// Agent runs with NO image tool — images are generated in a dedicated
// downstream step from `image` directive objects the agent attaches to
// each question. Decoupling keeps the agent's tool loop short (no
// minutes-long fal.ai calls inside agent.generate()'s timeout window)
// and lets image failures degrade gracefully instead of propagating as
// agent errors.
export function createCurriculumQuizWriterAgent() {
  return new Agent({
    id: "curriculum-quiz-writer",
    name: "Curriculum Quiz Writer",
    model: LESSON_WRITER_MODEL,
    instructions:
      "You are an assessment writer for career readiness education. Generate quiz and test questions as JSON arrays.",
    memory: defaultMastraMemory,
  });
}

export const curriculumQuizWriterAgent = createCurriculumQuizWriterAgent();
