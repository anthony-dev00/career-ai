// apps/ai/src/mastra/agents/curriculum/ai-editor.ts
//
// Plan 5 — Curriculum AI Editor agent.
//
// Shared agent behind Layer 1 (inline) and Layer 2 (per-element) edits.
// Callers can either use the Mastra Agent API (`.generate(messages)`) via
// @mastra/client-js, or import the prompt helpers and call
// `openai.responses.create` directly (matches the pattern used in
// apps/ai/src/mastra/lib/work-simulation/search/role-context.ts).
import { Agent } from "@mastra/core/agent";
import { defaultMastraMemory } from "../../memory";
import { LESSON_WRITER_MODEL } from "../../lib/curriculum/constants";

const EDITOR_INSTRUCTIONS = [
  "You are a careful curriculum editor for career-readiness education.",
  "You receive an existing content snippet and a specific edit request.",
  "Your job is to produce a faithful replacement that preserves voice,",
  "reading level, and structural shape of the original. Never add",
  "commentary, never wrap output in markdown code fences, and never",
  "re-state the instruction. For JSON element edits, return a single",
  "JSON object whose top-level `type` field matches the original.",
].join(" ");

export function createCurriculumAiEditorAgent() {
  return new Agent({
    id: "curriculum-ai-editor",
    name: "Curriculum AI Editor",
    model: LESSON_WRITER_MODEL,
    instructions: EDITOR_INSTRUCTIONS,
    memory: defaultMastraMemory,
  });
}

export const curriculumAiEditorAgent = createCurriculumAiEditorAgent();
