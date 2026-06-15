import assert from "node:assert/strict";

import Markdoc from "@markdoc/markdoc";

import { descriptionMarkdocConfig } from "@/lib/markdoc/description-config";
import { normalizeDescriptionMarkdown } from "@/lib/markdoc/normalize";

test("normalizes CTA tags to self-closing Markdoc so trailing content still renders", () => {
  const markdown = [
    "Before CTA.",
    "",
    '{% CTA href="https://thorne.ai" label="Open resource" %}',
    "",
    "## After CTA",
    "Still visible.",
  ].join("\n");

  const normalized = normalizeDescriptionMarkdown(markdown);
  assert.match(
    normalized,
    /\{% cta href="https:\/\/thorne\.ai" label="Open resource" \/%\}/,
  );

  const ast = Markdoc.parse(normalized);
  const errors = Markdoc.validate(ast, descriptionMarkdocConfig);
  assert.deepEqual(errors, []);

  const transformed = Markdoc.transform(ast, descriptionMarkdocConfig) as {
    children?: Array<{ name?: string }>;
  };
  const topLevelTagNames = (transformed.children ?? [])
    .map((child) => child.name)
    .filter(Boolean);

  assert.deepEqual(topLevelTagNames, ["Paragraph", "CtaPanel", "Heading", "Paragraph"]);
});

test("canonicalizes block tag casing for callout and spotlight", () => {
  const markdown = [
    '{% Callout type="warning" title="Heads up" %}',
    "Watch this step.",
    "{% /Callout %}",
    "",
    '{% SpotLight title="Persona" meta="Shift lead" %}',
    "A short profile.",
    "{% /SpotLight %}",
  ].join("\n");

  const normalized = normalizeDescriptionMarkdown(markdown);
  assert.match(normalized, /\{% callout type="warning" title="Heads up" %\}/);
  assert.match(normalized, /\{% \/callout %\}/);
  assert.match(normalized, /\{% spotlight title="Persona" meta="Shift lead" %\}/);
  assert.match(normalized, /\{% \/spotlight %\}/);

  const ast = Markdoc.parse(normalized);
  const errors = Markdoc.validate(ast, descriptionMarkdocConfig);
  assert.deepEqual(errors, []);
});

test("converts bracket-style tags (including malformed spotlight closing) into renderable Markdoc", () => {
  const markdown = [
    "[spotlight] Your role: General and Operations Manager. Keep the team steady. Make small choices fast. Share clear next steps. [/spotlight",
    "",
    "[callout] Heads-up risk: One person is out sick. This means you are short-staffed. Some work may slip. [/callout]",
    "",
    "[cta] You're ready. Use the dashboard, pick your top 3, assign owners and times, and send the update. [/cta]",
  ].join("\n");

  const normalized = normalizeDescriptionMarkdown(markdown);
  assert.match(normalized, /\{% spotlight title="Your role" %\}/);
  assert.match(normalized, /\{% \/spotlight %\}/);
  assert.match(normalized, /\{% callout %\}/);
  assert.match(normalized, /\{% \/callout %\}/);
  assert.match(normalized, /\{% cta label="You're ready\./);
  assert.match(normalized, /\/%\}/);

  const ast = Markdoc.parse(normalized);
  const errors = Markdoc.validate(ast, descriptionMarkdocConfig);
  assert.deepEqual(errors, []);

  const transformed = Markdoc.transform(ast, descriptionMarkdocConfig) as {
    children?: Array<{ name?: string }>;
  };
  const topLevelTagNames = (transformed.children ?? [])
    .map((child) => child.name)
    .filter(Boolean);

  assert.deepEqual(topLevelTagNames, ["SpotlightCard", "Callout", "CtaPanel"]);
});
