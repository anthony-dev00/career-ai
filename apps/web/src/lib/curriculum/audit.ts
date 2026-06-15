import type { PrismaClient } from "@thorneai/db";
import type { AuditEvent } from "@thorneai/types/audit";

import { emitAuditEvent } from "@/lib/audit/log";
import { CurriculumAuditAction } from "./audit-actions";
import type { CurriculumAuditActionType } from "./audit-actions";

// Re-export constants from the browser-safe module so existing
// server-side imports (`from "@/lib/curriculum/audit"`) keep working.
export {
  CurriculumAuditAction,
  type CurriculumAuditActionType,
} from "./audit-actions";

type PrismaTransactionClient = Omit<
  PrismaClient,
  "$connect" | "$disconnect" | "$on" | "$transaction" | "$use" | "$extends"
>;

/**
 * Map the legacy `curriculum.*` action strings (still used by call sites)
 * onto the new shared `AuditEvent` taxonomy. The mapping picks the closest
 * existing event so we don't grow the enum during this retrofit; per Phase
 * 7 we may introduce dedicated curriculum events.
 */
const ACTION_TO_EVENT: Record<CurriculumAuditActionType, AuditEvent> = {
  [CurriculumAuditAction.MEMBER_INVITED]: "MEMBER_INVITED",
  [CurriculumAuditAction.MEMBER_REMOVED]: "MEMBER_REMOVED",
  [CurriculumAuditAction.MEMBER_SUSPENDED]: "MEMBER_BANNED",
  [CurriculumAuditAction.MEMBER_UNSUSPENDED]: "MEMBER_UNBANNED",
  [CurriculumAuditAction.ROLE_CHANGED]: "MEMBER_ROLE_CHANGED",
  [CurriculumAuditAction.IDD_CHANGED]: "MEMBER_IDD_CHANGED",
  [CurriculumAuditAction.CLASS_CREATED]: "CLASS_CREATED",
  [CurriculumAuditAction.STUDENT_ENROLLED]: "STUDENT_ENROLLED",
  [CurriculumAuditAction.STUDENT_REMOVED]: "STUDENT_UNENROLLED",
  [CurriculumAuditAction.CURRICULUM_ASSIGNED]: "CURRICULUM_PUBLISHED",
  [CurriculumAuditAction.ORG_NAME_UPDATED]: "TENANT_UPDATED",
  [CurriculumAuditAction.ORG_TIMEZONE_UPDATED]: "TENANT_UPDATED",
  [CurriculumAuditAction.JOIN_CODE_GENERATED]: "JOIN_CODE_GENERATED",
  [CurriculumAuditAction.JOIN_CODE_DISABLED]: "JOIN_CODE_REVOKED",
  [CurriculumAuditAction.STUDENT_SELF_ENROLLED]: "STUDENT_ENROLLED",
  [CurriculumAuditAction.TEMPLATE_SUBSCRIBED]: "SUBSCRIPTION_CHANGED",
  [CurriculumAuditAction.TEMPLATE_UNSUBSCRIBED]: "SUBSCRIPTION_CHANGED",
  // Curriculum content edit; the closest existing taxonomy entry is
  // CURRICULUM_PUBLISHED (used for content-pipeline mutations).
  [CurriculumAuditAction.VIDEO_REPLACED]: "CURRICULUM_PUBLISHED",
};

// Curriculum actions whose `target` parameter is a User.id (not a class /
// template / member-row id). For these we set OrganizationAuditLog.targetUserId
// so the row joins cleanly to the user pivot. For all other actions we keep
// targetUserId null and stash `target` inside metadata.
const TARGET_IS_USER_ID: ReadonlySet<CurriculumAuditActionType> = new Set([
  CurriculumAuditAction.STUDENT_ENROLLED,
  CurriculumAuditAction.STUDENT_REMOVED,
  CurriculumAuditAction.STUDENT_SELF_ENROLLED,
]);

/**
 * Thin wrapper around `emitAuditEvent` that preserves the legacy curriculum
 * call-site signature.
 *
 * The `tx` parameter is accepted (and ignored) so the existing 14 call
 * sites can keep passing their transaction client without churning every
 * route. The underlying `emitAuditEvent` does its own write via the
 * default Prisma client — outside the caller's transaction. This is fine
 * for audit logs: the audit row should NOT roll back when the parent
 * business transaction does (we want to capture the attempt either way).
 *
 * `details` flows into the OrganizationAuditLog `metadata` blob along with
 * the original curriculum action string so call sites that previously
 * pivoted on `details.action` (or the row's `action` column) keep working
 * once Phase 5 adds a generic `metadata.action` filter.
 */
export async function logCurriculumAudit(
  _tx: PrismaTransactionClient,
  params: {
    actorId: string;
    organizationId: string;
    action: CurriculumAuditActionType;
    /// Domain identifier — usually a member-row id, sometimes a User.id
    /// for actions in `TARGET_IS_USER_ID`. Always preserved in metadata
    /// when it isn't the User.id so callers can resolve it later.
    target: string;
    /// Optional explicit User.id to denormalize into
    /// OrganizationAuditLog.targetUserId so the audit feed renders the
    /// student's name/email instead of "(unknown user)". Use this when
    /// the action's `target` is a domain id (e.g. a member-row id) but
    /// the call site has the linked User.id at hand. Falls back to the
    /// `TARGET_IS_USER_ID` allowlist for legacy callers.
    targetUserId?: string | null;
    details?: Record<string, unknown>;
  },
): Promise<void> {
  const event = ACTION_TO_EVENT[params.action];
  const targetIsUser = TARGET_IS_USER_ID.has(params.action);
  const resolvedTargetUserId =
    params.targetUserId ?? (targetIsUser ? params.target : null);
  await emitAuditEvent({
    event,
    organizationId: params.organizationId,
    actorId: params.actorId,
    targetUserId: resolvedTargetUserId,
    metadata: {
      ...(params.details ?? {}),
      curriculumAction: params.action,
      // Preserve the domain target whenever it's not already the User.id
      // — keeps the audit row reversible to the source row (member,
      // class, etc.) for downstream reports.
      ...(resolvedTargetUserId === params.target
        ? {}
        : { target: params.target }),
    },
  });
}
