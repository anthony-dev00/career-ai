import { prisma, type SsoConfig, type SsoCertificate } from "@thorneai/db";

/**
 * Pure builders + read-side helpers for the @better-auth/sso compatibility
 * column sync.
 *
 * Split out from `ba-mirror.ts` so the JSON-blob assembly logic can be
 * unit-tested without mocking Prisma — the writer in `ba-mirror.ts` (the
 * only function that calls `prisma.ssoConfig.update`) imports from here.
 *
 * Read helpers (`resolveProviderOwnerUserId`, `findRealDomain`) still touch
 * Prisma but only for `SELECT` shape — the writer composes them into a
 * single `update` call so callers see a consistent state.
 */

const AUTH_APP_URL = process.env.AUTH_APP_URL ?? "http://localhost:4000";
const WEB_APP_URL =
  process.env.WEB_APP_URL ??
  process.env.NEXT_PUBLIC_APP_URL ??
  process.env.APP_URL ??
  "http://localhost:3000";
const SAML_NAME_ID_FORMAT =
  "urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress";

export async function resolveProviderOwnerUserId(
  organizationId: string,
): Promise<string | null> {
  const admin = await prisma.organizationMember.findFirst({
    where: {
      organizationId,
      role: "ORG_ADMIN",
      status: "ACTIVE",
    },
    select: { userId: true },
    orderBy: { joinedAt: "asc" },
  });
  if (admin?.userId) return admin.userId;

  const anyMember = await prisma.organizationMember.findFirst({
    where: { organizationId, status: "ACTIVE" },
    select: { userId: true },
    orderBy: { joinedAt: "asc" },
  });
  return anyMember?.userId ?? null;
}

/**
 * Look up the most-trusted real domain for an SsoConfig (verified-first,
 * earliest-created tiebreak). Returns null when no `SsoDomain` row exists yet
 * — callers MUST fall back to the placeholder only when the column is
 * currently NULL/empty (first write), never overwriting a previously real
 * value with a placeholder on a transient lookup miss.
 */
export async function findRealDomain(
  organizationId: string,
  ssoConfigId: string,
): Promise<string | null> {
  const domain = await prisma.ssoDomain.findFirst({
    where: { organizationId, ssoConfigId },
    orderBy: [{ verifiedAt: "desc" }, { createdAt: "asc" }],
    select: { domain: true },
  });
  return domain?.domain ?? null;
}

export function placeholderDomain(ssoConfigId: string): string {
  return `placeholder-${ssoConfigId}.invalid`;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function buildSpMetadata(issuer: string, acsUrl: string): string {
  const entityId = escapeXml(issuer);
  const location = escapeXml(acsUrl);
  return [
    `<EntityDescriptor xmlns="urn:oasis:names:tc:SAML:2.0:metadata" entityID="${entityId}">`,
    `<SPSSODescriptor AuthnRequestsSigned="false" WantAssertionsSigned="true" protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">`,
    `<NameIDFormat>${SAML_NAME_ID_FORMAT}</NameIDFormat>`,
    `<AssertionConsumerService Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST" Location="${location}" index="0" isDefault="true"/>`,
    `</SPSSODescriptor>`,
    `</EntityDescriptor>`,
  ].join("");
}

export function buildSamlConfig(
  ssoConfig: Pick<
    SsoConfig,
    "id" | "idpEntityId" | "idpSsoUrl" | "idpMetadataUrl"
  >,
  certs: Pick<SsoCertificate, "x509Cert" | "isPrimary">[],
): string {
  const issuer = `${AUTH_APP_URL}/api/auth/sso/saml2/sp/metadata/${ssoConfig.id}`;
  const acsUrl = `${AUTH_APP_URL}/api/auth/sso/saml2/sp/acs/${ssoConfig.id}`;
  const callbackUrl = `${WEB_APP_URL}/dashboard`;

  const primary = certs.find((c) => c.isPrimary) ?? certs[0];
  const cert = primary?.x509Cert ?? "";

  const samlConfig: Record<string, unknown> = {
    issuer,
    entryPoint: ssoConfig.idpSsoUrl ?? "",
    cert,
    callbackUrl,
    audience: issuer,
    wantAssertionsSigned: true,
    identifierFormat: SAML_NAME_ID_FORMAT,
    spMetadata: {
      entityID: issuer,
      metadata: buildSpMetadata(issuer, acsUrl),
    },
  };

  // SAML SLO is intentionally not advertised in the JSON blob. The
  // `idpSloUrl` scalar column on SsoConfig still captures the
  // IdP-configured logout endpoint for future use, but the better-auth
  // SAML plugin has SLO disabled at the ThorneAI tier (see the
  // refactor(auth) commits dropping the legacy SLO plugin). Re-emit
  // `singleLogoutService` here only when product re-enables SLO.
  if (
    ssoConfig.idpEntityId ||
    ssoConfig.idpSsoUrl ||
    ssoConfig.idpMetadataUrl
  ) {
    samlConfig.idpMetadata = {
      ...(ssoConfig.idpEntityId ? { entityID: ssoConfig.idpEntityId } : {}),
      ...(ssoConfig.idpSsoUrl
        ? {
            singleSignOnService: [
              {
                Binding:
                  "urn:oasis:names:tc:SAML:2.0:bindings:HTTP-Redirect",
                Location: ssoConfig.idpSsoUrl,
              },
            ],
          }
        : {}),
      ...(cert ? { cert } : {}),
    };
  }

  return JSON.stringify(samlConfig);
}

export function buildOidcConfig(
  ssoConfig: Pick<SsoConfig, "clientId" | "clientSecret" | "issuerUrl">,
): string {
  const oidcConfig: Record<string, unknown> = {
    clientId: ssoConfig.clientId ?? "",
    clientSecret: ssoConfig.clientSecret ?? "",
    issuer: ssoConfig.issuerUrl ?? "",
    discoveryEndpoint: ssoConfig.issuerUrl
      ? `${ssoConfig.issuerUrl.replace(/\/$/, "")}/.well-known/openid-configuration`
      : "",
    pkce: false,
  };
  return JSON.stringify(oidcConfig);
}
