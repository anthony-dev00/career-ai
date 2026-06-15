import { factoryId, seq } from "./index.js";

export interface SsoRoleMapping {
  id: string;
  ssoConfigId: string;
  attribute: string;
  operator: "EQUALS" | "CONTAINS" | "STARTS_WITH" | "REGEX";
  value: string;
  role: "STUDENT" | "TEACHER" | "ORG_ADMIN";
  priority: number;
}

export function createSsoRoleMapping(overrides: Partial<SsoRoleMapping> = {}): SsoRoleMapping {
  const n = seq();
  return {
    id: factoryId(),
    ssoConfigId: `sso-cfg-${n}`,
    attribute: "groups",
    operator: "CONTAINS" as const,
    value: "teachers",
    role: "TEACHER" as const,
    priority: 0,
    ...overrides,
  };
}
