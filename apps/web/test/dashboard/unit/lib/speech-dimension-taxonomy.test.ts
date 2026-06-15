import assert from "node:assert/strict";

import {
  classifySpeechDimensionLabel,
  groupSpeechDimensionCounts,
  groupSpeechScorecardItems,
} from "@/lib/speech/dimension-taxonomy";

test("classifySpeechDimensionLabel maps granular coaching labels into stable families", () => {
  assert.deepEqual(classifySpeechDimensionLabel("Phrasing / Pauses"), {
    rawLabel: "Phrasing / Pauses",
    normalizedLabel: "phrasing pauses",
    canonicalLabel: "Pauses & phrasing",
    groupKey: "delivery",
    groupLabel: "Delivery & fluency",
    groupDescription: "Pace, pauses, fillers, and articulation.",
  });

  assert.equal(
    classifySpeechDimensionLabel("Clarity / Word Choice").canonicalLabel,
    "Wording & precision"
  );
  assert.equal(
    classifySpeechDimensionLabel("Structure / Transitions").groupKey,
    "structure"
  );
  assert.equal(
    classifySpeechDimensionLabel("Confidence / Energy").groupKey,
    "presence"
  );
});

test("groupSpeechDimensionCounts breaks noisy labels into semantic sub-graphs", () => {
  const grouped = groupSpeechDimensionCounts([
    { label: "Pace", count: 6 },
    { label: "Phrasing / Pauses", count: 4 },
    { label: "Fillers / Repetition", count: 3 },
    { label: "Clarity / Word Choice", count: 5 },
    { label: "Technical Terminology", count: 2 },
    { label: "Structure / Transitions", count: 4 },
    { label: "Opening & Closing Impact", count: 3 },
    { label: "Confidence / Energy", count: 2 },
    { label: "Loudness", count: 1 },
  ]);

  assert.deepEqual(
    grouped.map((group) => group.label),
    [
      "Delivery & fluency",
      "Clarity & language",
      "Structure & messaging",
      "Voice & presence",
    ]
  );

  assert.deepEqual(
    grouped[0]?.items.map((item) => item.type),
    ["Pace", "Pauses & phrasing", "Filler control"]
  );
  assert.deepEqual(
    grouped[1]?.items.map((item) => item.type),
    ["Wording & precision", "Terminology"]
  );
});

test("groupSpeechScorecardItems collapses related scorecard labels before charting", () => {
  const groups = groupSpeechScorecardItems([
    { name: "Pace", score: 58, rationale: "Too fast" },
    { name: "Phrasing / Pauses", score: 62, rationale: "Uneven pauses" },
    { name: "Clarity / Word Choice", score: 66, rationale: "Tighten wording" },
    { name: "Technical Terminology", score: 72, rationale: "Needs simplification" },
    { name: "Structure / Transitions", score: 70, rationale: "Improve flow" },
    { name: "Confidence / Energy", score: 75, rationale: "More projection" },
  ]);

  assert.deepEqual(
    groups.map((group) => group.label),
    [
      "Delivery & fluency",
      "Clarity & language",
      "Structure & messaging",
      "Voice & presence",
    ]
  );

  assert.deepEqual(
    groups[1]?.items.map((item) => item.name),
    ["Wording & precision", "Terminology"]
  );
  assert.equal(groups[3]?.average, 75);
});
