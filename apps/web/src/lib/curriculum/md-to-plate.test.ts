import { describe, it, expect, vi } from "vitest";
import type { PlateElement, PlateText } from "./md-to-plate";

// ---------------------------------------------------------------------------
// Mock the plugin imports so tests run without the full Next.js app context
// ---------------------------------------------------------------------------

vi.mock(
  "@/components/curriculum/editor/plugins/youtube-plugin",
  () => {
    const YOUTUBE_ELEMENT_TYPE = "youtube_embed";

    function extractYouTubeId(url: string): string | null {
      if (!url) return null;
      // Standard watch URL: https://www.youtube.com/watch?v=ID
      const watchMatch = url.match(
        /(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})/
      );
      if (watchMatch) return watchMatch[1];
      // Embed URL: https://www.youtube.com/embed/ID
      const embedMatch = url.match(/youtube\.com\/embed\/([\w-]{11})/);
      if (embedMatch) return embedMatch[1];
      return null;
    }

    return { YOUTUBE_ELEMENT_TYPE, extractYouTubeId };
  }
);

vi.mock(
  "@/components/curriculum/editor/plugins/image-plugin",
  () => ({ CURRICULUM_IMAGE_TYPE: "curriculum_image" })
);

// ---------------------------------------------------------------------------
// Import AFTER mocks are registered
// ---------------------------------------------------------------------------
import { markdownToPlate, plateToMarkdown } from "./md-to-plate";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
const p = (children: (PlateElement | PlateText)[]): PlateElement => ({ type: "p", children });
const text = (value: string, marks: Partial<Omit<PlateText, "text">> = {}): PlateText => ({
  text: value,
  ...marks,
});

// ---------------------------------------------------------------------------
// markdownToPlate
// ---------------------------------------------------------------------------

describe("markdownToPlate", () => {
  // --- Headings ---
  it("converts h1", () => {
    expect(markdownToPlate("# Hello")).toEqual([
      { type: "h1", children: [text("Hello")] },
    ]);
  });

  it("converts h2", () => {
    expect(markdownToPlate("## World")).toEqual([
      { type: "h2", children: [text("World")] },
    ]);
  });

  it("converts h3", () => {
    expect(markdownToPlate("### Deep")).toEqual([
      { type: "h3", children: [text("Deep")] },
    ]);
  });

  it("caps headings at h3 for h4+", () => {
    const result = markdownToPlate("#### Too Deep");
    expect(result[0].type).toBe("h3");
  });

  // --- Paragraphs ---
  it("converts a plain paragraph", () => {
    expect(markdownToPlate("Hello world")).toEqual([
      p([text("Hello world")]),
    ]);
  });

  it("returns empty paragraph for empty string", () => {
    expect(markdownToPlate("")).toEqual([p([text("")])]);
  });

  it("returns empty paragraph for whitespace-only string", () => {
    expect(markdownToPlate("   ")).toEqual([p([text("")])]);
  });

  // --- Inline marks ---
  it("converts bold", () => {
    expect(markdownToPlate("**text**")).toEqual([
      p([text("text", { bold: true })]),
    ]);
  });

  it("converts italic", () => {
    expect(markdownToPlate("*text*")).toEqual([
      p([text("text", { italic: true })]),
    ]);
  });

  it("converts strikethrough", () => {
    expect(markdownToPlate("~~text~~")).toEqual([
      p([text("text", { strikethrough: true })]),
    ]);
  });

  it("converts inline code", () => {
    expect(markdownToPlate("`code`")).toEqual([
      p([{ text: "code", code: true }]),
    ]);
  });

  it("converts nested bold+italic (***text***)", () => {
    const result = markdownToPlate("***text***");
    const inline = (result[0] as PlateElement).children[0] as PlateText;
    expect(inline.bold).toBe(true);
    expect(inline.italic).toBe(true);
    expect(inline.text).toBe("text");
  });

  // --- Links ---
  it("converts links", () => {
    expect(markdownToPlate("[Anthropic](https://anthropic.com)")).toEqual([
      p([
        {
          type: "a",
          url: "https://anthropic.com",
          children: [text("Anthropic")],
        },
      ]),
    ]);
  });

  // --- Images ---
  it("converts images to curriculum_image", () => {
    const result = markdownToPlate("![alt text](https://example.com/img.png)");
    expect(result[0]).toMatchObject({
      type: "curriculum_image",
      url: "https://example.com/img.png",
      alt: "alt text",
    });
  });

  // --- YouTube ---
  it("converts bare YouTube URL in paragraph to youtube_embed", () => {
    const result = markdownToPlate(
      "https://www.youtube.com/watch?v=dQw4w9WgXcQ"
    );
    expect(result[0]).toMatchObject({
      type: "youtube_embed",
      videoId: "dQw4w9WgXcQ",
    });
  });

  it("converts YouTube link node to youtube_embed", () => {
    const result = markdownToPlate(
      "[watch](https://www.youtube.com/watch?v=dQw4w9WgXcQ)"
    );
    expect(result[0]).toMatchObject({
      type: "youtube_embed",
      videoId: "dQw4w9WgXcQ",
    });
  });

  it("converts youtu.be short URL to youtube_embed", () => {
    const result = markdownToPlate("https://youtu.be/dQw4w9WgXcQ");
    expect(result[0]).toMatchObject({
      type: "youtube_embed",
      videoId: "dQw4w9WgXcQ",
    });
  });

  it("does NOT convert non-YouTube URLs to youtube_embed", () => {
    const result = markdownToPlate("https://example.com");
    expect(result[0].type).toBe("p");
  });

  // --- Lists ---
  it("converts unordered list", () => {
    const result = markdownToPlate("- Alpha\n- Beta");
    expect(result[0].type).toBe("ul");
    const ul = result[0] as PlateElement;
    expect(ul.children).toHaveLength(2);
    expect(ul.children[0] as PlateElement).toMatchObject({
        type: "li",
        children: [text("Alpha")],
    });
    expect(ul.children[1] as PlateElement).toMatchObject({
        type: "li",
        children: [text("Beta")],
    });
    });

  it("converts ordered list", () => {
    const result = markdownToPlate("1. First\n2. Second");
    expect(result[0].type).toBe("ol");
    const ol = result[0] as PlateElement;
    expect(ol.children[0] as PlateElement).toMatchObject({
        type: "li",
        children: [text("First")],
    });
  });

  // --- Other block types ---
  it("converts thematic break to hr", () => {
    const result = markdownToPlate("---");
    expect(result[0].type).toBe("hr");
  });

  it("converts fenced code block", () => {
    const result = markdownToPlate("```ts\nconst x = 1;\n```");
    expect(result[0]).toMatchObject({
      type: "code_block",
      lang: "ts",
      children: [{ text: "const x = 1;" }],
    });
  });

  it("converts blockquote", () => {
    const result = markdownToPlate("> A quote");
    expect(result[0].type).toBe("blockquote");
  });

  // --- Multi-block ---
  it("converts multiple blocks", () => {
    const result = markdownToPlate("# Title\n\nParagraph text.");
    expect(result).toHaveLength(2);
    expect(result[0].type).toBe("h1");
    expect(result[1].type).toBe("p");
  });
});

// ---------------------------------------------------------------------------
// plateToMarkdown
// ---------------------------------------------------------------------------

describe("plateToMarkdown", () => {
  it("converts h1 back to markdown", () => {
    expect(plateToMarkdown([{ type: "h1", children: [text("Hello")] }])).toBe(
      "# Hello"
    );
  });

  it("converts h2 back to markdown", () => {
    expect(plateToMarkdown([{ type: "h2", children: [text("World")] }])).toBe(
      "## World"
    );
  });

  it("converts paragraph back to markdown", () => {
    expect(plateToMarkdown([p([text("foo")])])).toBe("foo");
  });

  it("converts bold back to markdown", () => {
    expect(
      plateToMarkdown([p([text("bold", { bold: true })])])
    ).toBe("**bold**");
  });

  it("converts italic back to markdown", () => {
    expect(
      plateToMarkdown([p([text("italic", { italic: true })])])
    ).toBe("*italic*");
  });

  it("converts bold+italic back to markdown", () => {
    expect(
      plateToMarkdown([p([text("both", { bold: true, italic: true })])])
    ).toBe("***both***");
  });

  it("converts strikethrough back to markdown", () => {
    expect(
      plateToMarkdown([p([text("strike", { strikethrough: true })])])
    ).toBe("~~strike~~");
  });

  it("converts link back to markdown", () => {
    expect(
      plateToMarkdown([
        p([
          {
            type: "a",
            url: "https://example.com",
            children: [text("Example")],
          },
        ]),
      ])
    ).toBe("[Example](https://example.com)");
  });

  it("converts curriculum_image back to markdown", () => {
    expect(
      plateToMarkdown([
        {
          type: "curriculum_image",
          url: "https://example.com/img.png",
          alt: "alt",
          children: [text("")],
        },
      ])
    ).toBe("![alt](https://example.com/img.png)");
  });

  it("converts youtube_embed back to markdown", () => {
    expect(
      plateToMarkdown([
        {
          type: "youtube_embed",
          videoId: "dQw4w9WgXcQ",
          children: [text("")],
        },
      ])
    ).toBe("https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  });

  it("converts unordered list back to markdown", () => {
    const result = plateToMarkdown([
      {
        type: "ul",
        children: [
          { type: "li", children: [text("A")] },
          { type: "li", children: [text("B")] },
        ],
      },
    ]);
    expect(result).toBe("- A\n- B");
  });

  it("converts ordered list back to markdown", () => {
    const result = plateToMarkdown([
      {
        type: "ol",
        children: [
          { type: "li", children: [text("First")] },
          { type: "li", children: [text("Second")] },
        ],
      },
    ]);
    expect(result).toBe("1. First\n2. Second");
  });
});

// ---------------------------------------------------------------------------
// Round-trip
// ---------------------------------------------------------------------------

describe("round-trip (markdownToPlate → plateToMarkdown)", () => {
  function roundTrip(md: string): string {
    return plateToMarkdown(markdownToPlate(md));
  }

  it("round-trips a heading", () => {
    expect(roundTrip("# Hello")).toBe("# Hello");
  });

  it("round-trips a plain paragraph", () => {
    expect(roundTrip("Hello world")).toBe("Hello world");
  });

  it("round-trips bold text", () => {
    expect(roundTrip("**bold**")).toBe("**bold**");
  });

  it("round-trips italic text", () => {
    expect(roundTrip("*italic*")).toBe("*italic*");
  });

  it("round-trips a link", () => {
    expect(roundTrip("[text](https://example.com)")).toBe(
      "[text](https://example.com)"
    );
  });

  it("round-trips a YouTube URL", () => {
    const url = "https://www.youtube.com/watch?v=dQw4w9WgXcQ";
    expect(roundTrip(url)).toBe(url);
  });

  it("round-trips an image", () => {
    expect(roundTrip("![cat](https://example.com/cat.png)")).toBe(
      "![cat](https://example.com/cat.png)"
    );
  });

  it("round-trips a bulleted list", () => {
    expect(roundTrip("- Alpha\n- Beta")).toBe("- Alpha\n- Beta");
  });

  it("round-trips a numbered list", () => {
    expect(roundTrip("1. First\n2. Second")).toBe("1. First\n2. Second");
  });
});
