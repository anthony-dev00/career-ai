import { prismaAdapter } from "better-auth/adapters/prisma";
import { prisma } from "@thorneai/db";

/**
 * Prisma adapter for better-auth.
 *
 * API-shape note (better-auth 1.6.9): the installed `prismaAdapter` only
 * accepts `{ provider, debugLogs?, usePlural?, transaction? }` — it does NOT
 * take `modelName` or per-model remapping. Model-name remapping happens at
 * the top-level `betterAuth()` options via `user.modelName`,
 * `session.modelName`, etc. See `./better-auth.ts` for those mappings.
 *
 * Prisma model names match better-auth's canonical defaults:
 *   - "user"         -> Prisma `user` delegate (`users` table)
 *   - "session"      -> Prisma `session` delegate (`sessions` table)
 *   - "account"      -> Prisma `account` delegate (`accounts` table)
 *   - "verification" -> Prisma `verification` delegate (`verifications` table)
 */
const baseAdapter = prismaAdapter(prisma, {
  provider: "postgresql",
});

export const adapter: typeof baseAdapter = (options) => {
  const db = baseAdapter(options);
  return {
    ...db,
    async create<T extends Record<string, any>, R = T>(args: {
      model: string;
      data: Omit<Record<string, any>, "id">;
      select?: string[];
      forceAllowId?: boolean;
    }): Promise<R> {
      const data = args.data as Record<string, unknown>;
      if (
        (args.model === "member" || args.model === "organizationMember") &&
        data.role === "member"
      ) {
        const created = await db.create({
          ...args,
          data: {
            ...data,
            role: "STUDENT",
            provisionedBy: "SCIM",
          },
        });
        if (
          created &&
          typeof created === "object" &&
          "id" in created &&
          typeof created.id === "string"
        ) {
          await prisma.organizationMember.update({
            where: { id: created.id },
            data: { provisionedBy: "SCIM" },
          });
          return { ...created, provisionedBy: "SCIM" } as R;
        }
        return created as R;
      }
      return db.create(args);
    },
  };
};
