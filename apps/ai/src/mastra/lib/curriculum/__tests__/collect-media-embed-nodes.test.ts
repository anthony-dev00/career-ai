import { describe, it, expect } from "vitest";
import { collectMediaEmbedNodes } from "../persist-artifact";

describe("collectMediaEmbedNodes", () => {
  it("returns [] for an empty tree", () => {
    expect(collectMediaEmbedNodes([])).toEqual([]);
  });

  it("returns [] when there are no media_embed nodes", () => {
    const tree = [
      { type: "p", children: [{ text: "hello" }] },
      {
        type: "h2",
        children: [{ text: "heading" }],
      },
    ];
    expect(collectMediaEmbedNodes(tree)).toEqual([]);
  });

  it("collects top-level media_embed nodes", () => {
    const tree = [
      {
        type: "media_embed",
        videoId: "abc123",
        durationSec: 360,
        title: "A great explainer",
        channelName: "Khan Academy",
        url: "https://www.youtube.com/watch?v=abc123",
        data: { plateNodeId: "mb_abcdef0123456789" },
        children: [{ text: "" }],
      },
    ];
    const out = collectMediaEmbedNodes(tree);
    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({
      type: "media_embed",
      videoId: "abc123",
      durationSec: 360,
      title: "A great explainer",
      channelName: "Khan Academy",
      data: { plateNodeId: "mb_abcdef0123456789" },
    });
  });

  it("skips media_embed nodes without a plateNodeId", () => {
    const tree = [
      {
        type: "media_embed",
        videoId: "abc",
        data: {},
        children: [{ text: "" }],
      },
      {
        type: "media_embed",
        videoId: "def",
        data: { plateNodeId: "" },
        children: [{ text: "" }],
      },
    ];
    expect(collectMediaEmbedNodes(tree)).toEqual([]);
  });

  it("walks nested children (e.g. inside activity-step containers)", () => {
    const tree = [
      {
        type: "activity-step",
        children: [
          { type: "p", children: [{ text: "before" }] },
          {
            type: "media_embed",
            videoId: "vid1",
            durationSec: 240,
            title: "Inner video",
            channelName: "Edu Channel",
            data: { plateNodeId: "mb_inner1" },
            children: [{ text: "" }],
          },
        ],
      },
      {
        type: "media_embed",
        videoId: "vid2",
        durationSec: 120,
        title: "Top video",
        channelName: "Other Channel",
        data: { plateNodeId: "mb_inner2" },
        children: [{ text: "" }],
      },
    ];
    const out = collectMediaEmbedNodes(tree);
    expect(out).toHaveLength(2);
    expect(out.map((n) => n.data.plateNodeId)).toEqual([
      "mb_inner1",
      "mb_inner2",
    ]);
  });

  it("falls back to empty/zero on missing fields", () => {
    const tree = [
      {
        type: "media_embed",
        data: { plateNodeId: "mb_partial" },
        children: [{ text: "" }],
      },
    ];
    const out = collectMediaEmbedNodes(tree);
    expect(out).toEqual([
      {
        type: "media_embed",
        videoId: "",
        durationSec: 0,
        title: "",
        channelId: "",
        channelName: "",
        data: { plateNodeId: "mb_partial" },
      },
    ]);
  });

  it("propagates channelId when present on the Plate node", () => {
    const tree = [
      {
        type: "media_embed",
        videoId: "abc",
        durationSec: 60,
        title: "T",
        channelId: "UC_test_channel",
        channelName: "Test Channel",
        data: { plateNodeId: "mb_ch" },
        children: [{ text: "" }],
      },
    ];
    const out = collectMediaEmbedNodes(tree);
    expect(out).toHaveLength(1);
    expect(out[0].channelId).toBe("UC_test_channel");
  });

  it("tolerates non-array root input", () => {
    expect(collectMediaEmbedNodes(null)).toEqual([]);
    expect(collectMediaEmbedNodes(undefined)).toEqual([]);
    expect(collectMediaEmbedNodes("string")).toEqual([]);
  });
});
