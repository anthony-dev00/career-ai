import type { SsoConfig } from "@thorneai/db";
import { factoryId } from "./index.js";

export function createSsoConfig(overrides?: Partial<SsoConfig>): SsoConfig {
  const now = new Date();

  return {
    id: factoryId(),
    organizationId: factoryId(),
    provider: "GOOGLE_OIDC",
    protocol: "OIDC",
    clientId: null,
    clientSecret: null,
    issuerUrl: null,
    idpEntityId: null,
    idpSsoUrl: null,
    idpSloUrl: null,
    idpMetadataUrl: null,
    provisioningMode: "AUTO_PROVISION",
    passwordFallback: true,
    defaultRole: "STUDENT",
    sessionTtlHours: 24,
    enforceSSO: false,
    enabled: true,
    verifiedAt: null,
    breakGlassActiveUntil: null,
    breakGlassActivatedBy: null,
    // @better-auth/sso compatibility columns. Default to null — tests
    // exercising the SSO sign-in path should override these with a
    // `samlConfig` / `oidcConfig` JSON blob plus a `primaryDomain` and
    // `createdByUserId`.
    oidcConfig: null,
    samlConfig: null,
    createdByUserId: null,
    primaryDomain: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}
