import { factoryId, seq } from "./index.js";

export function createScimConfig(overrides: Record<string, unknown> = {}) {
  const n = seq();
  return {
    id: factoryId(),
    ssoConfigId: `sso-cfg-${n}`,
    tokenHash: `hash-${n}`,
    lastSyncAt: null,
    totalUsers: 0,
    totalGroups: 0,
    enabled: true,
    createdAt: new Date(),
    ...overrides,
  };
}
