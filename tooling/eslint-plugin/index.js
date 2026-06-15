/**
 * @thorneai/eslint-plugin — repo-local ESLint plugin.
 *
 * Holds custom rules that enforce conventions specific to this monorepo.
 * Pure CommonJS so it works with both Next.js's FlatCompat layer and any
 * future flat-config setup elsewhere.
 */
const noDirectAuditCreate = require("./rules/no-direct-audit-create");
const noDirectLlmImport = require("./rules/no-direct-llm-import");

module.exports = {
  meta: {
    name: "@thorneai/eslint-plugin",
    version: "0.0.1",
  },
  rules: {
    "no-direct-audit-create": noDirectAuditCreate,
    "no-direct-llm-import": noDirectLlmImport,
  },
};
