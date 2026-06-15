import type { FastifyPluginAsync } from "fastify";
import { prisma } from "@thorneai/db";

export const orgLookupPlugin: FastifyPluginAsync = async (app) => {
  app.get<{ Params: { slug: string } }>(
    "/api/auth/org/:slug",
    async (request, reply) => {
      const { slug } = request.params;

      const org = await prisma.organization.findFirst({
        where: { loginSlug: slug },
        select: {
          id: true,
          name: true,
          ssoConfigs: {
            where: { enabled: true },
            select: {
              id: true,
              provider: true,
              passwordFallback: true,
              enforceSSO: true,
            },
          },
        },
      });

      if (!org) {
        return reply.code(404).send({ error: "Organization not found" });
      }

      if (org.ssoConfigs.length === 0) {
        return reply.send({
          organizationId: org.id,
          orgName: org.name,
          ssoRequired: false,
        });
      }

      if (org.ssoConfigs.length === 1) {
        const ssoConfig = org.ssoConfigs[0]!;
        return reply.send({
          organizationId: org.id,
          orgName: org.name,
          ssoRequired: true,
          provider: ssoConfig.provider,
          ssoConfigId: ssoConfig.id,
          passwordFallback: ssoConfig.passwordFallback,
          enforceSSO: ssoConfig.enforceSSO,
        });
      }

      return reply.send({
        organizationId: org.id,
        orgName: org.name,
        ssoRequired: true,
        multipleProviders: true,
        ssoConfigs: org.ssoConfigs.map((config) => ({
          provider: config.provider,
          ssoConfigId: config.id,
        })),
      });
    },
  );
};
