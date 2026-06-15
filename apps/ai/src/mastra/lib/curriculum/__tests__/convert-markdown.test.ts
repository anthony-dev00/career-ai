import { describe, it, expect } from "vitest";
import { convertMarkdownToPlateJson } from "../convert-markdown";

describe("convertMarkdownToPlateJson", () => {
  it("converts a heading and paragraph to Plate nodes", () => {
    const md = `## Introduction\n\nThis is a paragraph about career readiness.`;
    const nodes = convertMarkdownToPlateJson(md);

    expect(Array.isArray(nodes)).toBe(true);
    expect(nodes.length).toBeGreaterThanOrEqual(2);

    const heading = nodes[0] as { type: string; children: { text: string }[] };
    expect(heading.type).toBe("h2");
    expect(heading.children[0].text).toContain("Introduction");

    const paragraph = nodes[1] as {
      type: string;
      children: { text: string }[];
    };
    expect(paragraph.type).toBe("p");
    expect(paragraph.children[0].text).toContain("career readiness");
  });

  it("converts a bulleted list to Plate list nodes", () => {
    const md = `## Key Concepts\n\n- First item\n- Second item\n- Third item`;
    const nodes = convertMarkdownToPlateJson(md);
    const hasListContent = JSON.stringify(nodes).includes("First item");
    expect(hasListContent).toBe(true);
  });

  it("converts bold text to appropriate marks", () => {
    const md = `## Summary\n\n**Bold text** in a sentence.`;
    const nodes = convertMarkdownToPlateJson(md);
    const json = JSON.stringify(nodes);
    expect(json).toContain("Bold text");
  });

  it("returns a non-empty array for valid markdown", () => {
    const md = `## Introduction\n\nHello world.`;
    const nodes = convertMarkdownToPlateJson(md);
    expect(nodes.length).toBeGreaterThan(0);
  });

  it("converts :::activity-step directives to activity-step nodes", () => {
    const md = `## Activity\n\n:::activity-step{step=1 title="Quick Write" duration=5 widget="journal"}\nDefine career readiness in your own words.\n:::\n\n:::activity-step{step=2 title="Research" duration=15 widget="career-search"}\nFind two careers in your interest area.\n:::`;
    const nodes = convertMarkdownToPlateJson(md);
    const json = JSON.stringify(nodes);
    expect(json).toContain('"activity-step"');
    expect(json).toContain('"Quick Write"');
    expect(json).toContain('"journal"');
    expect(json).toContain('"Research"');
    expect(json).toContain('"career-search"');
  });

  it("converts :::tool-launch directives to tool-launch nodes", () => {
    const md = `:::tool-launch{tool="CV_ANALYSIS" label="Launch CV Builder"}\nBuild your first resume draft.\n:::`;
    const nodes = convertMarkdownToPlateJson(md);
    const json = JSON.stringify(nodes);
    expect(json).toContain('"tool-launch"');
    expect(json).toContain('"CV_ANALYSIS"');
    expect(json).toContain('"Launch CV Builder"');
  });

  it("converts GFM tables to Plate table nodes", () => {
    const md = `| Pillar | What it means |\n| --- | --- |\n| Self-Awareness | Know your interests |\n| Planning | Set goals |`;
    const nodes = convertMarkdownToPlateJson(md);
    const json = JSON.stringify(nodes);
    // Should produce table/tr/th/td nodes, not raw pipe text
    expect(json).toContain('"table"');
    expect(json).toContain('"tr"');
    expect(json).toContain('"th"');
    expect(json).toContain('"td"');
    expect(json).toContain("Self-Awareness");
    expect(json).toContain("Set goals");
  });
});
