/**
 * @fileoverview Bans direct `openai` / `@anthropic-ai/sdk` imports outside of
 * a small allowlist of bootstrap files. All LLM calls must go through
 * `withLLMSpan` / `withStreamingLLMSpan` from `@thorneai/logger` so that cost
 * tracking, latency, and model metadata are emitted to OTel.
 *
 * The allowlist exists for shared-client bootstrap modules (e.g.
 * `apps/web/src/lib/openai.ts`) which export a configured `OpenAI` instance —
 * those legitimately import the bare SDK because they ARE the singleton; user
 * code consumes them via `getOpenAIClient()` and is then expected to wrap any
 * call in `withLLMSpan`.
 */

"use strict";

const BANNED_MODULES = new Set(["openai", "@anthropic-ai/sdk"]);

// Built-in suffix-glob allowlist for the obvious bootstrap modules. Apps can
// extend this via the `allow` rule option.
const DEFAULT_ALLOWLIST = [
  "**/lib/openai-client.ts",
  "**/lib/openai.ts",
  "**/lib/anthropic-client.ts",
  "**/lib/anthropic.ts",
];

/** @type {import('eslint').Rule.RuleModule} */
module.exports = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Disallow direct `openai`/`@anthropic-ai/sdk` imports outside the OTel-wrapped helpers. " +
        "Use withLLMSpan / withStreamingLLMSpan from @thorneai/logger to ensure cost tracking.",
      recommended: false,
    },
    schema: [
      {
        type: "object",
        properties: {
          allow: { type: "array", items: { type: "string" } },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      noDirect:
        "Direct '{{module}}' imports skip OTel cost tracking. Wrap calls with withLLMSpan from '@thorneai/logger', or add this file to the allowlist if it's a shared client/bootstrap module.",
    },
  },
  create(context) {
    const opts = context.options[0] || {};
    const allow = [...DEFAULT_ALLOWLIST, ...(opts.allow || [])];
    const filename = context.getFilename();

    // Cheap suffix-match against allowlist patterns. Patterns starting with
    // "**/" are treated as suffix matches; literal otherwise. Keeps this rule
    // dependency-free (no minimatch).
    const isAllowed = allow.some((pattern) => {
      const tail = pattern.startsWith("**/") ? pattern.slice(3) : pattern;
      return filename.endsWith(tail);
    });
    if (isAllowed) return {};

    return {
      ImportDeclaration(node) {
        const src = node.source.value;
        if (typeof src !== "string") return;
        if (BANNED_MODULES.has(src)) {
          context.report({
            node,
            messageId: "noDirect",
            data: { module: src },
          });
        }
      },
      // Also catch dynamic `import("openai")` and `require("openai")`.
      CallExpression(node) {
        // require("openai")
        if (
          node.callee.type === "Identifier" &&
          node.callee.name === "require" &&
          node.arguments.length === 1 &&
          node.arguments[0].type === "Literal" &&
          typeof node.arguments[0].value === "string" &&
          BANNED_MODULES.has(node.arguments[0].value)
        ) {
          context.report({
            node,
            messageId: "noDirect",
            data: { module: node.arguments[0].value },
          });
          return;
        }
        // import("openai")
        if (
          node.callee.type === "Import" &&
          node.arguments.length === 1 &&
          node.arguments[0].type === "Literal" &&
          typeof node.arguments[0].value === "string" &&
          BANNED_MODULES.has(node.arguments[0].value)
        ) {
          context.report({
            node,
            messageId: "noDirect",
            data: { module: node.arguments[0].value },
          });
        }
      },
    };
  },
};
