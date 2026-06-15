import { describe, it, expect } from "vitest";
import {
  parseVideoDirectives,
  tokenizeMarkdown,
  stitchVideos,
} from "../directives";

const SAMPLE = `## Activity
Some intro.

<!-- VIDEO: query="how to write a teen resume" purpose="concept" placement="activity" maxDurationMin=6 reflection="Name two sections you would emphasize." -->
:::activity-step{step=1 title="Reflect on the video" duration=4 widget="journal"}
Reflect.
:::
`;

describe("parseVideoDirectives", () => {
  it("parses one well-formed directive", () => {
    const ds = parseVideoDirectives(SAMPLE);
    expect(ds).toHaveLength(1);
    expect(ds[0].query).toBe("how to write a teen resume");
    expect(ds[0].purpose).toBe("concept");
    expect(ds[0].placement).toBe("activity");
    expect(ds[0].maxDurationMin).toBe(6);
    expect(ds[0].reflection).toContain("Name two sections");
  });

  it("skips directives missing required attrs", () => {
    const bad = `<!-- VIDEO: query="x" -->`;
    expect(parseVideoDirectives(bad)).toEqual([]);
  });
});

describe("tokenize / stitch round-trip", () => {
  it("replaces directive with token then restores with replacement", () => {
    const ds = parseVideoDirectives(SAMPLE);
    const tok = tokenizeMarkdown(SAMPLE, ds);
    expect(tok).toContain(ds[0].token);
    const stitched = stitchVideos(tok, [
      { token: ds[0].token, replacement: "<!-- replaced -->" },
    ]);
    expect(stitched).toContain("<!-- replaced -->");
    expect(stitched).not.toContain(ds[0].token);
  });

  it("renders empty replacement when null", () => {
    const ds = parseVideoDirectives(SAMPLE);
    const tok = tokenizeMarkdown(SAMPLE, ds);
    const stitched = stitchVideos(tok, [
      { token: ds[0].token, replacement: null },
    ]);
    expect(stitched).not.toContain(ds[0].token);
  });
});

describe("stitchVideos handles `$` in replacements", () => {
  // `String.prototype.replace(string, string)` interprets `$&`, `$'`,
  // `` $` ``, and `$$` in the replacement string as special patterns
  // even though the search is a plain string. A video title or
  // reflection that contains a literal `$` would corrupt the stitched
  // output if we didn't pass the replacement through a function.
  it("treats `$`-bearing replacement strings as literal text", () => {
    const tokenized = "before __TOKEN_0__ after";
    const replacement = `<!-- title="Save $& after taxes" reflection="$10 cost" -->`;
    const out = stitchVideos(tokenized, [
      { token: "__TOKEN_0__", replacement },
    ]);
    expect(out).toBe(`before ${replacement} after`);
    // Sanity: none of the `$`-sequences got expanded into matched text.
    expect(out).not.toContain("__TOKEN_0__");
    expect(out).toContain("$&");
    expect(out).toContain("$10");
  });
});

describe("tokenize swallows the paired reflection activity-step", () => {
  // The lesson writer prompt requires the LLM to emit an
  // `:::activity-step{widget="journal"}` block immediately after every
  // VIDEO directive. `buildVideoReplacement` emits its OWN reflection
  // step, so if `tokenizeMarkdown` only swallowed the directive line we'd
  // ship two identical reflection steps per resolved video.
  it("removes the LLM-emitted activity-step alongside the directive", () => {
    const ds = parseVideoDirectives(SAMPLE);
    expect(ds).toHaveLength(1);
    // The paired step should be part of the swallowed range.
    expect(ds[0].consumeText).toContain('<!-- VIDEO:');
    expect(ds[0].consumeText).toContain(':::activity-step{');
    expect(ds[0].consumeText.trimEnd().endsWith(':::')).toBe(true);

    const tok = tokenizeMarkdown(SAMPLE, ds);
    expect(tok).toContain(ds[0].token);
    expect(tok).not.toContain('<!-- VIDEO:');
    // The LLM-authored activity-step must be gone too.
    expect(tok).not.toContain(':::activity-step{');
    expect(tok).not.toContain('Reflect.');
  });

  it("leaves `consumeText` as just the directive when no paired step is present", () => {
    const md =
      `<!-- VIDEO: query="x" purpose="concept" placement="activity" maxDurationMin=6 reflection="r" -->\n` +
      `Just a paragraph, no activity-step here.\n`;
    const ds = parseVideoDirectives(md);
    expect(ds).toHaveLength(1);
    expect(ds[0].consumeText).toBe(ds[0].raw);
  });
});

describe("tokenize handles duplicate directives", () => {
  it("assigns distinct tokens to two identical raw directives", () => {
    const dup = `## Activity\n` +
      `<!-- VIDEO: query="x" purpose="concept" placement="activity" maxDurationMin=6 reflection="r" -->\n` +
      `step1\n\n` +
      `<!-- VIDEO: query="x" purpose="concept" placement="activity" maxDurationMin=6 reflection="r" -->\n` +
      `step2\n`;
    const ds = parseVideoDirectives(dup);
    expect(ds).toHaveLength(2);
    expect(ds[0].token).not.toBe(ds[1].token);

    const tok = tokenizeMarkdown(dup, ds);
    expect(tok).toContain(ds[0].token);
    expect(tok).toContain(ds[1].token);
    // No raw VIDEO directive remains
    expect(tok).not.toContain("<!-- VIDEO:");
  });

  it("tolerates '>' character inside attribute values", () => {
    const md = `<!-- VIDEO: query="resume > cv" purpose="concept" placement="activity" maxDurationMin=6 reflection="why?" -->`;
    const ds = parseVideoDirectives(md);
    expect(ds).toHaveLength(1);
    expect(ds[0].query).toBe("resume > cv");
  });

  it("decodes `&quot;` inside attribute values instead of truncating", () => {
    // The system prompt instructs the LLM to escape literal `"` as
    // `&quot;` so the marker stays well-formed. Decode back here so the
    // student-facing reflection prompt isn't silently truncated at the
    // first quote.
    const md = `<!-- VIDEO: query="x" purpose="concept" placement="activity" maxDurationMin=6 reflection="What does &quot;ATS&quot; mean to you?" -->`;
    const ds = parseVideoDirectives(md);
    expect(ds).toHaveLength(1);
    expect(ds[0].reflection).toBe(`What does "ATS" mean to you?`);
  });
});
