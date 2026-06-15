import assert from "node:assert/strict";

import { upsertLiveKitTranscriptionSegment } from "@/components/simulation/scenes/InteractionScene/Call/utils";

test("replaces interim transcript text with the final segment text", () => {
  const interim = upsertLiveKitTranscriptionSegment(undefined, {
    id: "segment-1",
    text: "Library west entr",
    final: false,
    timestamp: 100,
  });

  assert.equal(interim.text, "Library west entr");
  assert.equal(interim.isFinal, false);
  assert.ok(interim.segments);

  const final = upsertLiveKitTranscriptionSegment(interim.segments, {
    id: "segment-1",
    text: "Library west entrance",
    final: true,
    timestamp: 150,
  });

  assert.equal(final.text, "Library west entrance");
  assert.equal(final.isFinal, true);
  assert.equal(final.segments, undefined);
});

test("keeps multiple transcription segments in arrival order", () => {
  const first = upsertLiveKitTranscriptionSegment(undefined, {
    id: "segment-1",
    text: "Open items first",
    final: true,
    timestamp: 100,
  });

  const second = upsertLiveKitTranscriptionSegment(
    first.segments ??
      new Map([
        [
          "segment-1",
          {
            id: "segment-1",
            text: "Open items first",
            final: true,
            timestamp: 100,
          },
        ],
      ]),
    {
      id: "segment-2",
      text: "then the Library wallet event",
      final: false,
      timestamp: 200,
    },
  );

  assert.equal(second.text, "Open items first then the Library wallet event");
  assert.equal(second.isFinal, false);
});
