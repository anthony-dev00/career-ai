/**
 * @fileoverview Bans direct `prisma.adminAuditLog.create*` /
 * `prisma.organizationAuditLog.create*` / `prisma.ssoAuditLog.create*`
 * calls. All audit writes must go through `emitAuditEvent` /
 * `emitAdminAuditEvent` so that humanized labels, denormalized names, and
 * correlation IDs are populated consistently.
 *
 * The two helper files themselves are allowlisted by path because they
 * legitimately call `prisma.*AuditLog.create` as the implementation.
 */

const ALLOWED = [
  /apps\/auth\/src\/lib\/audit\.ts$/,
  /apps\/web\/src\/lib\/audit\/log\.ts$/,
];

// Match `<anything>.adminAuditLog.create(...)` / `.createMany(...)` so the
// rule catches both the global `prisma` accessor and the per-transaction
// `tx` client used inside `prisma.$transaction(async (tx) => { ... })`.
// The plan only listed `prisma.*` but the same hazard applies to `tx.*`,
// and most existing callers wrap creates in transactions.
const FORBIDDEN_RE =
  /\b(adminAuditLog|organizationAuditLog|ssoAuditLog)\.(create|createMany)\b/;

/** @type {import('eslint').Rule.RuleModule} */
module.exports = {
  meta: {
    type: "problem",
    docs: {
      description:
        "Forbid direct prisma audit-log creates; use emitAuditEvent / emitAdminAuditEvent instead.",
      recommended: false,
    },
    schema: [],
    messages: {
      useHelper:
        "Use emitAuditEvent / emitAdminAuditEvent helper instead of direct prisma audit-log create.",
    },
  },
  create(context) {
    const filename = context.getFilename();
    if (ALLOWED.some((re) => re.test(filename))) return {};

    return {
      MemberExpression(node) {
        const src = context.getSourceCode().getText(node);
        if (FORBIDDEN_RE.test(src)) {
          context.report({ node, messageId: "useHelper" });
        }
      },
    };
  },
};
