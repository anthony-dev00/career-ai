import assert from "node:assert/strict";

import {
  getInterviewTranscriptDecision,
  normalizeInterviewTranscriptText,
} from "@/lib/interview-transcript";

test("normalizeInterviewTranscriptText collapses whitespace", () => {
  assert.equal(
    normalizeInterviewTranscriptText("  Hello   there \n general   Kenobi  "),
    "Hello there general Kenobi",
  );
});

test("ignores an exact same-role duplicate inside the dedupe window", () => {
  const createdAt = new Date("2026-02-28T10:00:00.000Z").toISOString();
  const decision = getInterviewTranscriptDecision(
    {
      role: "ai",
      text: "Could you tell me about yourself?",
      createdAt,
    },
    {
      role: "ai",
      text: "Could you tell me about yourself?",
      createdAt: new Date("2026-02-28T10:00:01.000Z").toISOString(),
    },
  );

  assert.deepEqual(decision, {
    action: "ignore",
    text: "Could you tell me about yourself?",
  });
});

test("updates the current turn when the SDK sends a fuller version of the same prompt", () => {
  const decision = getInterviewTranscriptDecision(
    {
      role: "ai",
      text: "Could you tell me about yourself in terms of your professional experience and qualifications for the Software Developers, Applications position?",
      createdAt: new Date("2026-02-28T10:00:00.000Z").toISOString(),
    },
    {
      role: "ai",
      text: "I appreciate you sharing that information, but for this Software Developers, Applications position, I'd like to focus on your technical skills and programming experience. Could you tell me about yourself in terms of your professional experience and qualifications for the Software Developers, Applications position?",
      createdAt: new Date("2026-02-28T10:00:03.000Z").toISOString(),
    },
  );

  assert.deepEqual(decision, {
    action: "update",
    text: "I appreciate you sharing that information, but for this Software Developers, Applications position, I'd like to focus on your technical skills and programming experience. Could you tell me about yourself in terms of your professional experience and qualifications for the Software Developers, Applications position?",
  });
});

test("appends when the role changes or the turn is genuinely new", () => {
  const roleChangeDecision = getInterviewTranscriptDecision(
    {
      role: "ai",
      text: "Tell me about yourself.",
      createdAt: new Date("2026-02-28T10:00:00.000Z").toISOString(),
    },
    {
      role: "user",
      text: "I build web apps with React and TypeScript.",
      createdAt: new Date("2026-02-28T10:00:03.000Z").toISOString(),
    },
  );

  assert.deepEqual(roleChangeDecision, {
    action: "append",
    text: "I build web apps with React and TypeScript.",
  });

  const newTurnDecision = getInterviewTranscriptDecision(
    {
      role: "ai",
      text: "Tell me about yourself.",
      createdAt: new Date("2026-02-28T10:00:00.000Z").toISOString(),
    },
    {
      role: "ai",
      text: "What programming languages are you strongest in?",
      createdAt: new Date("2026-02-28T10:01:30.000Z").toISOString(),
    },
  );

  assert.deepEqual(newTurnDecision, {
    action: "append",
    text: "What programming languages are you strongest in?",
  });
});
