import { describe, it, expect } from "vitest";
import { buildVideoReplacement } from "../plate";
import type { YTVideoDetail } from "../search";
import { convertMarkdownToPlateJson } from "../../convert-markdown";

const VID: YTVideoDetail = {
  videoId: "abc123",
  title: "How to write a great resume",
  channelId: "UCx",
  channelName: "Khan Academy",
  durationSec: 360,
  hasCaptions: true,
  embeddable: true,
  contentRating: {},
  viewCount: 100,
  likeCount: 10,
  publishedAt: "2024-01-01T00:00:00Z",
};

describe("buildVideoReplacement", () => {
  it("emits a MEDIA_EMBED comment + paired reflection step", () => {
    const r = buildVideoReplacement({
      video: VID,
      reflection: "What did you learn?",
      reflectionStepNumber: 4,
    });
    expect(r.markdown).toMatch(/^<!--\s*MEDIA_EMBED:.*-->/m);
    expect(r.markdown).toContain(`videoId="abc123"`);
    expect(r.markdown).toContain(`:::activity-step{step=4`);
    expect(r.markdown).toContain(`widget="journal"`);
    expect(r.markdown).toContain("What did you learn?");
  });

  it("clamps reflection step duration to [3, 5]", () => {
    const r = buildVideoReplacement({
      video: { ...VID, durationSec: 30 },
      reflection: "x",
      reflectionStepNumber: 1,
    });
    expect(r.markdown).toMatch(/duration=3/);
    const r2 = buildVideoReplacement({
      video: { ...VID, durationSec: 1200 },
      reflection: "x",
      reflectionStepNumber: 1,
    });
    expect(r2.markdown).toMatch(/duration=5/);
  });

  it("escapes quotes in title", () => {
    const r = buildVideoReplacement({
      video: { ...VID, title: 'A "great" video' },
      reflection: "x",
      reflectionStepNumber: 1,
    });
    expect(r.markdown).toContain("&quot;great&quot;");
  });

  it("generates a unique plateNodeId", () => {
    const a = buildVideoReplacement({
      video: VID,
      reflection: "x",
      reflectionStepNumber: 1,
    });
    const b = buildVideoReplacement({
      video: VID,
      reflection: "x",
      reflectionStepNumber: 1,
    });
    expect(a.plateNodeId).not.toBe(b.plateNodeId);
    expect(a.plateNodeId).toMatch(/^mb_[0-9a-f]{16}$/);
  });

  it("includes channelId, channelName, durationSec, and reflection in the comment attrs", () => {
    const r = buildVideoReplacement({
      video: VID,
      reflection: "Reflect now",
      reflectionStepNumber: 2,
    });
    // `channelId` rides the marker end-to-end so `LessonVideoBlock` rows
    // get the real id (not the previous empty-string fallback).
    expect(r.markdown).toContain(`channelId="UCx"`);
    expect(r.markdown).toContain(`channelName="Khan Academy"`);
    expect(r.markdown).toContain(`durationSec="360"`);
    expect(r.markdown).toContain(`reflection="Reflect now"`);
    expect(r.markdown).toContain(`nodeId="${r.plateNodeId}"`);
  });

  it("escapes quotes in channelName and reflection", () => {
    const r = buildVideoReplacement({
      video: { ...VID, channelName: 'Channel "X"' },
      reflection: 'Did you "really" learn?',
      reflectionStepNumber: 1,
    });
    expect(r.markdown).toContain(`channelName="Channel &quot;X&quot;"`);
    expect(r.markdown).toContain(`reflection="Did you &quot;really&quot; learn?"`);
  });
});

describe("buildVideoReplacement → convertMarkdownToPlateJson integration", () => {
  it("round-trips into a media_embed Plate node with data.plateNodeId", () => {
    const r = buildVideoReplacement({
      video: VID,
      reflection: "What did you learn?",
      reflectionStepNumber: 4,
    });
    const nodes = convertMarkdownToPlateJson(r.markdown) as Array<
      Record<string, unknown>
    >;
    const embed = nodes.find((n) => n.type === "media_embed") as
      | {
          type: string;
          url: string;
          videoId: string;
          durationSec: number;
          title: string;
          channelName: string;
          reflectionPrompt: string;
          data: { plateNodeId: string };
        }
      | undefined;
    expect(embed).toBeDefined();
    expect(embed!.url).toBe("https://www.youtube.com/watch?v=abc123");
    expect(embed!.videoId).toBe("abc123");
    expect(embed!.durationSec).toBe(360);
    expect(embed!.title).toBe("How to write a great resume");
    expect(embed!.channelName).toBe("Khan Academy");
    expect(embed!.reflectionPrompt).toBe("What did you learn?");
    expect(embed!.data.plateNodeId).toBe(r.plateNodeId);

    // Paired activity-step node should also be present
    const step = nodes.find((n) => n.type === "activity-step") as
      | { type: string; stepNumber: number; widgetType: string }
      | undefined;
    expect(step).toBeDefined();
    expect(step!.stepNumber).toBe(4);
    expect(step!.widgetType).toBe("journal");
  });

  it("decodes &quot; entities back to literal quotes in title", () => {
    const r = buildVideoReplacement({
      video: { ...VID, title: 'A "great" video' },
      reflection: "x",
      reflectionStepNumber: 1,
    });
    const nodes = convertMarkdownToPlateJson(r.markdown) as Array<
      Record<string, unknown>
    >;
    const embed = nodes.find((n) => n.type === "media_embed") as
      | { title: string }
      | undefined;
    expect(embed?.title).toBe('A "great" video');
  });

  it("round-trips channelId from the marker onto the Plate node", () => {
    // The MEDIA_EMBED marker now carries `channelId`, the postprocess
    // parser knows the key, and the web `MediaEmbedNode` type accepts
    // it. This pin asserts the integration end-to-end so a future
    // schema drift between AI and web is caught here.
    const r = buildVideoReplacement({
      video: { ...VID, channelId: "UC_round_trip_test" },
      reflection: "x",
      reflectionStepNumber: 1,
    });
    const nodes = convertMarkdownToPlateJson(r.markdown) as Array<
      Record<string, unknown>
    >;
    const embed = nodes.find((n) => n.type === "media_embed") as
      | { channelId: string }
      | undefined;
    expect(embed?.channelId).toBe("UC_round_trip_test");
  });

  it("survives a title containing the HTML comment terminator (-->)", () => {
    // YouTube titles can include `-->` (e.g. "How to write a CV --> get
    // hired"). The marker comment used to be tokenised at the FIRST
    // `-->` it saw, splitting our attribute body into a half-marker
    // and garbage text. `escapeAttr` now neutralises this — verify
    // the title round-trips intact.
    const r = buildVideoReplacement({
      video: { ...VID, title: "How to write a CV --> get hired" },
      reflection: "x",
      reflectionStepNumber: 1,
    });
    // The serialized marker must NOT contain a literal `-->` inside
    // the comment body (otherwise the markdown tokenizer would close
    // the comment early).
    const markerBody = r.markdown.split("<!-- MEDIA_EMBED:")[1]?.split("-->")[0];
    expect(markerBody).toBeDefined();
    expect(markerBody!.includes("-->")).toBe(false);

    const nodes = convertMarkdownToPlateJson(r.markdown) as Array<
      Record<string, unknown>
    >;
    const embed = nodes.find((n) => n.type === "media_embed") as
      | { title: string }
      | undefined;
    expect(embed?.title).toBe("How to write a CV --> get hired");
  });
});
