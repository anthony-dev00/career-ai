import { scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import {
  hashPassword as baHash,
  verifyPassword as baVerify,
} from "better-auth/crypto";
import { prisma } from "@thorneai/db";
import { logger } from "./logger";

const scryptAsync = promisify(scrypt);

const LEGACY_PREFIX = "legacy-scrypt-r8:";

/**
 * Verify a legacy hash (Node crypto.scrypt, N=16384 r=8 p=1 dkLen=64).
 * Format: "salt_hex:derived_hex"
 */
async function verifyLegacyHash(
  password: string,
  hash: string,
): Promise<boolean> {
  const [saltHex, hashHex] = hash.split(":");
  if (!saltHex || !hashHex) return false;
  const derived = (await scryptAsync(
    password,
    Buffer.from(saltHex, "hex"),
    64,
  )) as Buffer;
  return timingSafeEqual(Buffer.from(hashHex, "hex"), derived);
}

/**
 * Re-hash with better-auth's parameters (N=16384 r=16 p=1 dkLen=64)
 * and update the account row, stripping the legacy prefix.
 */
async function rehashAndUpdate(
  userId: string,
  password: string,
): Promise<void> {
  const newHash = await baHash(password);
  await prisma.account.updateMany({
    where: { userId, providerId: "credential" },
    data: { password: newHash },
  });
  logger.info({ userId }, "Migrated legacy password hash to current format");
}

/**
 * Custom password config for better-auth's `emailAndPassword.password`.
 *
 * - `verify`: detects the "legacy-scrypt-r8:" prefix on migrated hashes,
 *   verifies with old parameters, then transparently re-hashes on success.
 * - `hash`: delegates to better-auth's default hasher.
 */
export interface PasswordConfig {
  hash: (password: string) => Promise<string>;
  verify: (data: { hash: string; password: string }) => Promise<boolean>;
}

export const legacyPasswordVerifier: PasswordConfig = {
  hash: (password: string) => baHash(password),

  async verify({
    hash,
    password,
  }: {
    hash: string;
    password: string;
  }): Promise<boolean> {
    if (!hash.startsWith(LEGACY_PREFIX)) {
      return baVerify({ hash, password });
    }

    const legacyHash = hash.slice(LEGACY_PREFIX.length);
    const valid = await verifyLegacyHash(password, legacyHash);

    if (valid) {
      // Find the account to get the userId for rehash.
      // better-auth calls verify with the hash from accounts.password,
      // so we look up the account by its password value.
      const account = await prisma.account.findFirst({
        where: { password: hash, providerId: "credential" },
        select: { userId: true },
      });
      if (account) {
        rehashAndUpdate(account.userId, password).catch((err) =>
          logger.error({ err }, "Failed to rehash legacy password"),
        );
      }
    }

    return valid;
  },
};
