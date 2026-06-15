import type { FastifyPluginAsync } from "fastify";
import { prisma, SsoAuditEvent } from "@thorneai/db";
import type { AuditEvent } from "@thorneai/types/audit";
import {
  emitAuditEvent,
  queryAuditLogs,
  type AuditLogFilters,
} from "../../lib/audit";
import {
  generateAccessLog,
  generateProvisioningHistory,
  generateRoleChangeHistory,
  generateActiveUsers,
  exportCsv,
} from "../../lib/compliance-reports";
import { activateBreakGlass, deactivateBreakGlass } from "../../lib/break-glass";
import { verifyInternalApiKey } from "../../middleware/internal-api-key";
import { logger } from "../../lib/logger";

const VALID_AUDIT_EVENTS = new Set(Object.values(SsoAuditEvent));

/**
 * Map web-tier action names (e.g. "auth.refresh.success") to the
 * corresponding `AuditEvent` value. Keep in sync with callers in
 * `apps/web/src/app/api/auth/**` and `apps/web/src/app/api/admin/**`.
 *
 * Adding a new action without a matching entry returns 400 — better
 * to fail loudly than to drop the event silently (the bug C1 fixed).
 *
 * NOTE: `auth.login.sso_required_rejected` is folded onto `AUTH_LOGIN_FAILED`
 * with `metadata.reason="sso_required"` — the new audit-event taxonomy in
 * `@thorneai/types/audit` does not preserve a separate enum entry for this
 * sub-case, but the metadata pivot keeps the semantic distinction queryable.
 */
const ACTION_TO_ENUM: Record<string, AuditEvent> = {
  // Refresh — both legs of the apps/web /api/auth/refresh route.
  "auth.refresh.success": "AUTH_REFRESH_SUCCESS",
  "auth.refresh.failure": "AUTH_REFRESH_FAILED",

  // Login (user) — apps/web /api/auth/login.
  "auth.login.success": "AUTH_LOGIN_SUCCESS",
  "auth.login.failure": "AUTH_LOGIN_FAILED",
  // Folded onto AUTH_LOGIN_FAILED — see note above.
  "auth.login.sso_required_rejected": "AUTH_LOGIN_FAILED",
  "auth.login.break_glass_used": "BREAK_GLASS_USED",

  // Login (admin) — apps/web /api/admin/login. Distinguished by the
  // `metadata.isAdmin` flag rather than a separate enum value.
  "admin.login.success": "AUTH_LOGIN_SUCCESS",
  "admin.login.failed": "AUTH_LOGIN_FAILED",

  // Logout — apps/web /api/auth/logout.
  "auth.logout": "AUTH_LOGOUT_SUCCESS",

  // Password reset — apps/web /api/auth/{forget,reset}-password.
  "auth.password_reset.requested": "AUTH_PASSWORD_RESET_REQUESTED",
  "auth.password_reset.completed": "AUTH_PASSWORD_RESET_COMPLETED",
  "auth.password_reset.sso_blocked": "AUTH_PASSWORD_RESET_SSO_BLOCKED",

  // Account migration — apps/web /api/user/migrate.
  "auth.account.migrated": "ACCOUNT_MIGRATED",
};

export const auditPlugin: FastifyPluginAsync = async (app) => {
  /**
   * POST /api/audit/events — Internal audit event ingestion.
   *
   * Called by the web tier (apps/web/src/lib/auth/audit-log.ts) to persist
   * auth events (login, logout, refresh, password-reset, ...) into
   * `sso_audit_logs`. Maps the web-tier's stable action names onto the
   * `SsoAuditEvent` enum via `ACTION_TO_ENUM`.
   *
   * Gated by `verifyInternalApiKey` — the route trusts whatever userId/
   * organizationId the caller supplies. The web tier signs requests with
   * X-Internal-Key, so this is only callable by us.
   *
   * Returns 200 on success even if the supplied `userId` no longer exists
   * (we drop the FK reference to null in that case rather than 500'ing —
   * audit logging must never break the calling request).
   */
  app.post<{
    Body: {
      action?: string;
      result?: "success" | "failure";
      userId?: string | null;
      organizationId?: string | null;
      ipAddress?: string | null;
      userAgent?: string | null;
      metadata?: Record<string, unknown>;
    };
  }>(
    "/api/audit/events",
    { preHandler: [verifyInternalApiKey] },
    async (request, reply) => {
      const body = request.body ?? {};
      const action = typeof body.action === "string" ? body.action : "";

      if (!action) {
        return reply.code(400).send({ error: "action is required" });
      }

      const event = ACTION_TO_ENUM[action];
      if (!event) {
        request.log.warn(
          { action },
          "[audit-events] unknown action — extend ACTION_TO_ENUM",
        );
        return reply.code(400).send({ error: `Unknown action: ${action}` });
      }

      // Optional userId existence check. We DON'T reject the event when the
      // user has been deleted between the web tier capturing the userId and
      // this POST landing — we simply drop the reference to null. SsoAuditLog
      // intentionally has no FK relations (see schema.prisma:2526) so a stale
      // userId would never cascade-fail; this just keeps the audit row honest.
      let resolvedUserId: string | null = body.userId ?? null;
      if (resolvedUserId) {
        const exists = await prisma.user
          .findUnique({ where: { id: resolvedUserId }, select: { id: true } })
          .catch(() => null);
        if (!exists) {
          request.log.warn(
            { userId: resolvedUserId, action },
            "[audit-events] userId not found — recording event with userId null",
          );
          resolvedUserId = null;
        }
      }

      // Build the metadata blob. Stash the original action name so the
      // distinction between "auth.login.success" and "admin.login.success"
      // (both AUTH_LOGIN_SUCCESS) is preserved on the row, alongside the
      // result + any caller-supplied metadata.
      const metadata: Record<string, unknown> = {
        ...(body.metadata ?? {}),
        action,
        result: body.result ?? null,
      };

      try {
        await emitAuditEvent({
          event,
          organizationId: body.organizationId ?? null,
          actorId: resolvedUserId,
          targetUserId: resolvedUserId,
          ipAddress: body.ipAddress ?? null,
          userAgent: body.userAgent ?? null,
          metadata,
        });
      } catch (err) {
        // Audit logging must never break the caller's request. Log loudly
        // but return success — better than letting a Postgres hiccup on
        // sso_audit_logs cascade into a failed login response.
        logger.error(
          { err: String(err), action, event },
          "[audit-events] failed to persist audit row",
        );
      }

      return reply.send({ ok: true });
    },
  );

  /**
   * GET /api/audit — Query audit logs with filters
   * Requires X-Internal-Key header for service-to-service authorization.
   */
  app.get<{
    Querystring: {
      organizationId?: string;
      userId?: string;
      event?: string;
      from?: string;
      to?: string;
      cursor?: string;
      limit?: string;
    };
  }>("/api/audit", { preHandler: [verifyInternalApiKey] }, async (request, reply) => {
    const { organizationId, userId, event, from, to, cursor, limit } = request.query;

    if (!organizationId) {
      return reply.code(400).send({ error: "organizationId is required" });
    }

    const parsedFrom = from ? new Date(from) : undefined;
    const parsedTo = to ? new Date(to) : undefined;

    if (parsedFrom && !isFinite(parsedFrom.getTime())) {
      return reply.code(400).send({ error: "Invalid 'from' date" });
    }
    if (parsedTo && !isFinite(parsedTo.getTime())) {
      return reply.code(400).send({ error: "Invalid 'to' date" });
    }
    if (parsedFrom && parsedTo && parsedFrom > parsedTo) {
      return reply.code(400).send({ error: "'from' must be before 'to'" });
    }

    if (event && !VALID_AUDIT_EVENTS.has(event as SsoAuditEvent)) {
      return reply.code(400).send({ error: `Invalid event type: ${event}` });
    }

    const parsedLimit = limit ? parseInt(limit, 10) : 50;
    const safeLimit = Number.isNaN(parsedLimit) || parsedLimit <= 0 ? 50 : parsedLimit;

    const filters: AuditLogFilters = {
      organizationId,
      userId: userId ?? undefined,
      event: event ?? undefined,
      from: parsedFrom,
      to: parsedTo,
      cursor: cursor ?? undefined,
      limit: safeLimit,
    };

    const result = await queryAuditLogs(filters);
    return reply.send(result);
  });

  /**
   * GET /api/audit/export — Export a compliance report as CSV
   *
   * Query params:
   *   organizationId (required)
   *   type           (required): access | provisioning | roles | active
   *   from           (optional, ISO string — default: 30 days ago)
   *   to             (optional, ISO string — default: now)
   */
  app.get<{
    Querystring: {
      organizationId?: string;
      type?: string;
      from?: string;
      to?: string;
    };
  }>("/api/audit/export", { preHandler: [verifyInternalApiKey] }, async (request, reply) => {
    const { organizationId, type, from, to } = request.query;

    if (!organizationId) {
      return reply.code(400).send({ error: "organizationId is required" });
    }

    if (!type || !["access", "provisioning", "roles", "active"].includes(type)) {
      return reply
        .code(400)
        .send({ error: "type must be one of: access, provisioning, roles, active" });
    }

    const now = new Date();
    const defaultFrom = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const fromDate = from ? new Date(from) : defaultFrom;
    const toDate = to ? new Date(to) : now;

    if (!isFinite(fromDate.getTime()) || !isFinite(toDate.getTime())) {
      return reply.code(400).send({ error: "from and to must be valid dates" });
    }
    if (fromDate > toDate) {
      return reply.code(400).send({ error: "'from' must be before or equal to 'to'" });
    }

    let data: import("../../lib/compliance-reports").ReportRow[];

    if (type === "access") {
      data = await generateAccessLog(organizationId, fromDate, toDate);
    } else if (type === "provisioning") {
      data = await generateProvisioningHistory(organizationId, fromDate, toDate);
    } else if (type === "roles") {
      data = await generateRoleChangeHistory(organizationId, fromDate, toDate);
    } else {
      // active
      data = await generateActiveUsers(organizationId);
    }

    const csv = exportCsv(data);
    const filename = `${type}-report-${organizationId}-${now.toISOString().slice(0, 10)}.csv`;

    return reply
      .header("Content-Type", "text/csv")
      .header("Content-Disposition", `attachment; filename="${filename}"`)
      .send(csv);
  });

  /**
   * POST /internal/admin/break-glass — Activate break-glass for an org
   *
   * Body: { orgId (required), durationHours? (default 24), reason? }
   */
  app.post<{
    Body: {
      orgId?: string;
      durationHours?: number;
      reason?: string;
    };
  }>("/internal/admin/break-glass", async (request, reply) => {
    const { orgId, durationHours, reason } = request.body ?? {};

    if (!orgId) {
      return reply.code(400).send({ error: "orgId is required" });
    }

    const parsedDuration = typeof durationHours === "number" ? durationHours : 24;
    if (!Number.isFinite(parsedDuration) || parsedDuration < 1 || parsedDuration > 168) {
      return reply.code(400).send({ error: "durationHours must be between 1 and 168" });
    }

    const { activeUntil } = await activateBreakGlass(orgId, "SYSTEM_ADMIN", parsedDuration);

    return reply.send({
      success: true,
      orgId,
      activeUntil: activeUntil.toISOString(),
      durationHours: parsedDuration,
      reason: reason ?? null,
    });
  });

  /**
   * DELETE /internal/admin/break-glass/:orgId — Deactivate break-glass
   */
  app.delete<{
    Params: { orgId: string };
  }>("/internal/admin/break-glass/:orgId", async (request, reply) => {
    const { orgId } = request.params;

    await deactivateBreakGlass(orgId);

    return reply.send({ success: true });
  });
};
