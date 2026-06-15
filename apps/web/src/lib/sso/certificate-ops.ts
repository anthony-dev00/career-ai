import * as crypto from "node:crypto";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { mirrorSsoConfigToBaProvider } from "./ba-mirror";

/**
 * SAML certificate management.
 *
 * Owns the cert dedup/parse logic the admin UI calls into. The
 * `samlConfig` JSON column on `SsoConfig` is rebuilt after every cert
 * mutation so @better-auth/sso sees the active cert bundle.
 *
 * No Redis cache invalidation hook — better-auth/sso reads SsoConfig
 * fresh on each SAML callback (no in-process cache to bust).
 */

export interface ParsedCertificate {
  fingerprint: string;
  expiresAt: Date;
  subject: string;
}

/** Parse a PEM-encoded X.509 certificate and extract metadata. */
export function parseCertificate(pem: string): ParsedCertificate {
  const cert = new crypto.X509Certificate(pem);
  const fingerprint = crypto
    .createHash("sha256")
    .update(cert.raw)
    .digest("hex");
  const expiresAt = new Date(cert.validTo);
  const subject = cert.subject;
  return { fingerprint, expiresAt, subject };
}

export async function uploadCertificate(
  ssoConfigId: string,
  pem: string,
  isPrimary = true,
): Promise<{ id: string; fingerprint: string; expiresAt: Date }> {
  const { fingerprint, expiresAt } = parseCertificate(pem);

  if (expiresAt <= new Date()) {
    throw new Error("Certificate is already expired");
  }

  const existing = await prisma.ssoCertificate.findFirst({
    where: { ssoConfigId, fingerprint },
  });

  if (existing) {
    if (isPrimary && !existing.isPrimary) {
      await prisma.$transaction([
        prisma.ssoCertificate.updateMany({
          where: { ssoConfigId, isPrimary: true },
          data: { isPrimary: false },
        }),
        prisma.ssoCertificate.update({
          where: { id: existing.id },
          data: { isPrimary: true, expiresAt, x509Cert: pem },
        }),
      ]);
      logger.info(
        { ssoConfigId, fingerprint },
        "[sso/certificate-ops] existing cert promoted to primary",
      );
      await mirrorSsoConfigToBaProvider(ssoConfigId);
    } else {
      logger.info(
        { ssoConfigId, fingerprint },
        "[sso/certificate-ops] cert already exists — skipping upload",
      );
    }
    return { id: existing.id, fingerprint, expiresAt };
  }

  const cert = await prisma.$transaction(async (tx) => {
    if (isPrimary) {
      await tx.ssoCertificate.updateMany({
        where: { ssoConfigId, isPrimary: true },
        data: { isPrimary: false },
      });
    }
    return tx.ssoCertificate.create({
      data: {
        ssoConfigId,
        x509Cert: pem,
        fingerprint,
        isPrimary,
        expiresAt,
      },
    });
  });

  await mirrorSsoConfigToBaProvider(ssoConfigId);

  logger.info(
    { ssoConfigId, certId: cert.id, fingerprint, isPrimary },
    "[sso/certificate-ops] cert uploaded",
  );
  return { id: cert.id, fingerprint, expiresAt };
}

export async function getActiveCertificates(ssoConfigId: string) {
  return prisma.ssoCertificate.findMany({
    where: {
      ssoConfigId,
      expiresAt: { gt: new Date() },
    },
    orderBy: { isPrimary: "desc" },
  });
}

export async function removeCertificate(certId: string): Promise<void> {
  const cert = await prisma.ssoCertificate.findUnique({
    where: { id: certId },
  });
  if (!cert) throw new Error("Certificate not found");

  await prisma.ssoCertificate.delete({ where: { id: certId } });
  await mirrorSsoConfigToBaProvider(cert.ssoConfigId);
  logger.info(
    { certId, ssoConfigId: cert.ssoConfigId },
    "[sso/certificate-ops] cert removed",
  );
}
