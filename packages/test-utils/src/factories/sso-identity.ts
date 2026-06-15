import type { SsoIdentity } from "@thorneai/db";
import { factoryId, seq } from "./index.js";

export function createSsoIdentity(
  overrides?: Partial<SsoIdentity>,
): SsoIdentity {
  const n = seq();
  const now = new Date();

  return {
    id: factoryId(),
    userId: factoryId(),
    provider: "GOOGLE_OIDC",
    providerUserId: `google-sub-${n}`,
    email: `sso-user-${n}@test.example`,
    attributes: null,
    linkedAt: now,
    lastLoginAt: null,
    sessionIndex: null,
    ...overrides,
  };
}
