import { dirname } from "path";
import { fileURLToPath } from "url";
import { FlatCompat } from "@eslint/eslintrc";
import thorneaiPlugin from "@thorneai/eslint-plugin";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const compat = new FlatCompat({
  baseDirectory: __dirname,
});

const eslintConfig = [
  ...compat.extends("next/core-web-vitals", "next/typescript"),
  {
    ignores: ["node_modules/**"],
    linterOptions: {
      reportUnusedDisableDirectives: "error",
    },
    plugins: {
      "@thorneai": thorneaiPlugin,
    },
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "react/no-unescaped-entities": "error",
      "prefer-const": "error",
      // Audit-log writes must go through emitAuditEvent / emitAdminAuditEvent
      // helpers (apps/web/src/lib/audit/log.ts). Phase 4 of the audit-logs
      // human-readable rework retrofitted every direct prisma audit-create;
      // bump to `error` to keep new violations from sneaking in.
      "@thorneai/no-direct-audit-create": "error",
      // LLM call sites must go through withLLMSpan / withStreamingLLMSpan
      // (from @thorneai/logger) so cost, latency, and model metadata are
      // captured in OTel. Direct `openai` / `@anthropic-ai/sdk` imports drop
      // those signals on the floor. The shared bootstrap that constructs the
      // singleton client is allowlisted here — user code should consume it
      // via `getOpenAIClient()` (or equivalent) and wrap calls in withLLMSpan.
      "@thorneai/no-direct-llm-import": [
        "error",
        {
          allow: [
            // Files that legitimately import the bare SDK (shared singleton):
            "**/lib/openai.ts",
          ],
        },
      ],
    },
  },
];

export default eslintConfig;
