/**
 * Shared credential-account seeding helper.
 *
 * Used by:
 *   - `packages/db/src/seed/users.ts` (development seed)
 *   - `apps/web/test/curriculum/global-setup.ts` (Playwright E2E setup)
 *
 * Both call sites need to upsert a credential `account` row keyed by
 * `(providerId="credential", accountId=user.id)` with a password hash that
 * better-auth's `/api/auth/sign-in/email` will accept. The plugin uses
 * `@better-auth/utils/password` (scrypt N=16384, r=16, p=1, dkLen=64) — Node's
 * default `crypto.scrypt` parameters (r=8) are NOT compatible with the
 * verifier, so the hash MUST come from this exact module.
 *
 * `Account.id` has no `@default` on the schema, so we generate one
 * deterministically from the user id (`cred-<userId>`) so reseeds upsert
 * cleanly without churning the row identity.
 */

import { hashPassword } from "@better-auth/utils/password";

import type { PrismaClient } from "./generated/client.js";

export interface SeedCredentialAccountInput {
  prisma: PrismaClient;
  userId: string;
  password: string;
}

/**
 * Idempotently upsert the credential `account` row for a seeded user. If the
 * row exists, the password hash is rotated; otherwise a fresh row is
 * inserted with `id = cred-<userId>`.
 */
export async function seedCredentialAccount(
  input: SeedCredentialAccountInput,
): Promise<void> {
  const { prisma, userId, password } = input;
  const passwordHash = await hashPassword(password);

  await prisma.account.upsert({
    where: {
      providerId_accountId: {
        providerId: "credential",
        accountId: userId,
      },
    },
    update: {
      password: passwordHash,
      userId,
    },
    create: {
      id: `cred-${userId}`,
      providerId: "credential",
      accountId: userId,
      userId,
      password: passwordHash,
    },
  });
}
