import type { FastifyPluginAsync } from "fastify";
import { prisma, Prisma } from "@thorneai/db";
import {
  generateVerificationToken,
  checkDnsTxtRecord,
  isValidDomain,
  buildVerificationInstructions,
} from "../../lib/domain-verification";
import { logger } from "../../lib/logger";
import { emitAuditEvent } from "../../lib/audit";
import { verifyInternalApiKey } from "../../middleware/internal-api-key";

async function syncSsoConfigDomainState(ssoConfigId: string): Promise<void> {
  const verifiedDomain = await prisma.ssoDomain.findFirst({
    where: {
      ssoConfigId,
      verificationStatus: "VERIFIED",
      verifiedAt: { not: null },
    },
    orderBy: [{ verifiedAt: "desc" }, { createdAt: "asc" }],
    select: { domain: true, verifiedAt: true },
  });

  await prisma.ssoConfig.update({
    where: { id: ssoConfigId },
    data: verifiedDomain
      ? {
          primaryDomain: verifiedDomain.domain,
          verifiedAt: verifiedDomain.verifiedAt,
        }
      : {
          primaryDomain: null,
          verifiedAt: null,
        },
  });
}

export const domainsPlugin: FastifyPluginAsync = async (app) => {
  /**
   * POST /api/domains — Claim a domain for an organization.
   */
  app.post<{
    Body: { domain: string; organizationId: string; ssoConfigId: string };
  }>(
    "/api/domains",
    { preHandler: [verifyInternalApiKey] },
    async (request, reply) => {
      const { domain, organizationId, ssoConfigId } = request.body;

      if (!domain || !organizationId || !ssoConfigId) {
        return reply
          .code(400)
          .send({
            error: "domain, organizationId, and ssoConfigId are required",
          });
      }

      const normalizedDomain = domain.toLowerCase().trim();

      if (!isValidDomain(normalizedDomain)) {
        return reply.code(400).send({ error: "Invalid domain format" });
      }

      // Check global uniqueness — one org per domain
      const existingDomain = await prisma.ssoDomain.findUnique({
        where: { domain: normalizedDomain },
      });

      if (existingDomain) {
        if (existingDomain.organizationId === organizationId) {
          return reply.code(409).send({
            error: "Domain already claimed by this organization",
            domainId: existingDomain.id,
          });
        }
        return reply.code(409).send({
          error: "Domain is already claimed by another organization",
        });
      }

      // Verify ssoConfig belongs to the org
      const ssoConfig = await prisma.ssoConfig.findFirst({
        where: { id: ssoConfigId, organizationId },
      });
      if (!ssoConfig) {
        return reply
          .code(404)
          .send({ error: "SSO config not found for this organization" });
      }

      const verificationToken = generateVerificationToken();

      let ssoDomain: Awaited<ReturnType<typeof prisma.ssoDomain.create>>;
      try {
        ssoDomain = await prisma.ssoDomain.create({
          data: {
            domain: normalizedDomain,
            ssoConfigId,
            organizationId,
            verificationToken,
            verificationStatus: "PENDING",
          },
        });
      } catch (err) {
        // A concurrent request may have claimed the domain between our existence
        // check and the insert — surface this as a 409 rather than a 500.
        if (
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === "P2002"
        ) {
          return reply.code(409).send({ error: "Domain is already claimed" });
        }
        throw err;
      }

      logger.info(
        { domain: normalizedDomain, organizationId, domainId: ssoDomain.id },
        "Domain claimed",
      );
      const instructions = buildVerificationInstructions(
        normalizedDomain,
        verificationToken,
      );

      return reply.code(201).send({
        id: ssoDomain.id,
        domain: ssoDomain.domain,
        verificationStatus: ssoDomain.verificationStatus,
        verificationToken: ssoDomain.verificationToken,
        ...instructions,
      });
    },
  );

  /**
   * POST /api/domains/:id/verify — Trigger DNS verification.
   */
  app.post<{ Params: { id: string } }>(
    "/api/domains/:id/verify",
    { preHandler: [verifyInternalApiKey] },
    async (request, reply) => {
      const { id } = request.params;

      const domain = await prisma.ssoDomain.findUnique({ where: { id } });

      if (!domain) {
        return reply.code(404).send({ error: "Domain not found" });
      }

      const found = await checkDnsTxtRecord(
        domain.domain,
        domain.verificationToken,
      );

      if (found) {
        const updated = await prisma.ssoDomain.update({
          where: { id },
          data: {
            verificationStatus: "VERIFIED",
            verifiedAt: new Date(),
            lastCheckedAt: new Date(),
          },
        });
        await syncSsoConfigDomainState(domain.ssoConfigId);

        logger.info({ domain: domain.domain, domainId: id }, "Domain verified");
        await emitAuditEvent({
          event: "SSO_DOMAIN_VERIFIED",
          organizationId: domain.organizationId,
          actorId: null,
          metadata: { domain: domain.domain },
        });
        return reply.send({
          id: updated.id,
          domain: updated.domain,
          verificationStatus: updated.verificationStatus,
          verifiedAt: updated.verifiedAt,
        });
      }

      const updated = await prisma.ssoDomain.update({
        where: { id },
        data: {
          verificationStatus: "FAILED",
          lastCheckedAt: new Date(),
        },
      });

      logger.info(
        { domain: domain.domain, domainId: id },
        "Domain verification failed",
      );
      // Phase 7 deviation: dedicated audit event for the verify-failure path.
      // Operators tracking flapping domain configs / DNS propagation issues
      // need this surfaced in the org audit UI alongside SSO_DOMAIN_VERIFIED.
      try {
        await emitAuditEvent({
          event: "SSO_DOMAIN_VERIFICATION_FAILED",
          organizationId: domain.organizationId,
          actorId: null,
          metadata: {
            domain: domain.domain,
            reason: "DNS TXT record not found",
          },
        });
      } catch (err) {
        logger.error(
          { err, domainId: id },
          "[audit] SSO_DOMAIN_VERIFICATION_FAILED emit failed",
        );
      }
      return reply.code(422).send({
        id: updated.id,
        domain: updated.domain,
        verificationStatus: updated.verificationStatus,
        error: "DNS TXT record not found. Ensure the record has propagated.",
      });
    },
  );

  /**
   * GET /api/domains — List all domains for an organization.
   */
  app.get<{ Querystring: { organizationId: string } }>(
    "/api/domains",
    { preHandler: [verifyInternalApiKey] },
    async (request, reply) => {
      const { organizationId } = request.query;

      if (!organizationId) {
        return reply
          .code(400)
          .send({ error: "organizationId query parameter is required" });
      }

      const domains = await prisma.ssoDomain.findMany({
        where: { organizationId },
        orderBy: { createdAt: "desc" },
      });

      return reply.send({ domains });
    },
  );

  /**
   * DELETE /api/domains/:id — Remove a domain claim.
   */
  app.delete<{ Params: { id: string } }>(
    "/api/domains/:id",
    { preHandler: [verifyInternalApiKey] },
    async (request, reply) => {
      const { id } = request.params;

      const domain = await prisma.ssoDomain.findUnique({ where: { id } });

      if (!domain) {
        return reply.code(404).send({ error: "Domain not found" });
      }

      await prisma.ssoDomain.delete({ where: { id } });
      await syncSsoConfigDomainState(domain.ssoConfigId);

      logger.info({ domain: domain.domain, domainId: id }, "Domain removed");
      return reply.code(200).send({ success: true, domain: domain.domain });
    },
  );
};
