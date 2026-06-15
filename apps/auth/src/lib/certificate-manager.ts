import * as crypto from "node:crypto";
import { prisma } from "@thorneai/db";

/**
 * SAML certificate helpers used by the daily expiry-check cron and tests.
 *
 * Upload/remove/getActive helpers live in apps/web
 * (`apps/web/src/lib/sso/certificate-ops.ts`) so the admin UI does not have
 * to pivot through a Fastify hop.
 *
 * What remains here:
 * - `parseCertificate`: pure helper, used by tests and (potentially) by
 *   future internal cron jobs.
 * - `findExpiringCertificates`: queried by the daily expiry-check cron in
 *   `lib/jobs/certificate-expiry-check.ts`.
 */

/**
 * Parse a PEM-encoded X.509 certificate and extract metadata.
 */
export function parseCertificate(pem: string): {
  fingerprint: string;
  expiresAt: Date;
  subject: string;
} {
  const cert = new crypto.X509Certificate(pem);
  const fingerprint = crypto
    .createHash("sha256")
    .update(cert.raw)
    .digest("hex");
  const expiresAt = new Date(cert.validTo);
  const subject = cert.subject;
  return { fingerprint, expiresAt, subject };
}

/**
 * Find certificates expiring within the given number of days.
 */
export async function findExpiringCertificates(
  withinDays: number,
): Promise<Array<{ id: string; ssoConfigId: string; fingerprint: string; expiresAt: Date }>> {
  const threshold = new Date(Date.now() + withinDays * 24 * 60 * 60 * 1000);
  return prisma.ssoCertificate.findMany({
    where: {
      expiresAt: { gt: new Date(), lte: threshold },
    },
    select: { id: true, ssoConfigId: true, fingerprint: true, expiresAt: true },
  });
}
