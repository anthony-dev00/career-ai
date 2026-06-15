import { beforeEach, describe, it, expect, vi } from "vitest";
import type { OrganizationMemberRole } from "@thorneai/db";

const mockPrisma = vi.hoisted(() => ({
  ssoConfig: { findUnique: vi.fn() },
}));

vi.mock("@thorneai/db", async () => ({
  prisma: mockPrisma,
  Prisma: {
    PrismaClientKnownRequestError: class PrismaClientKnownRequestError extends Error {
      code: string;
      constructor(message = "", code = "") {
        super(message);
        this.code = code;
      }
    },
  },
}));

import {
  evaluateRoleMappings,
  getRoleForSso,
} from "../../../src/lib/sso-callbacks";

const ADMIN: OrganizationMemberRole = "ORG_ADMIN";
const TEACHER: OrganizationMemberRole = "TEACHER";
const STUDENT: OrganizationMemberRole = "STUDENT";

beforeEach(() => {
  vi.clearAllMocks();
});

describe("evaluateRoleMappings", () => {
  it("returns defaultRole when no rules", () => {
    const role = evaluateRoleMappings([], { groups: ["foo"] }, STUDENT);
    expect(role).toBe(STUDENT);
  });

  it("returns defaultRole when no rule matches", () => {
    const role = evaluateRoleMappings(
      [
        { attribute: "groups", operator: "HAS_GROUP", value: "admins", role: ADMIN, priority: 0 },
      ],
      { groups: ["users"] },
      STUDENT,
    );
    expect(role).toBe(STUDENT);
  });

  it("matches EQUALS operator", () => {
    const role = evaluateRoleMappings(
      [
        { attribute: "department", operator: "EQUALS", value: "engineering", role: ADMIN, priority: 0 },
      ],
      { department: "engineering" },
      STUDENT,
    );
    expect(role).toBe(ADMIN);
  });

  it("matches CONTAINS operator", () => {
    const role = evaluateRoleMappings(
      [
        { attribute: "title", operator: "CONTAINS", value: "Manager", role: TEACHER, priority: 0 },
      ],
      { title: "Senior Manager, Engineering" },
      STUDENT,
    );
    expect(role).toBe(TEACHER);
  });

  it("matches STARTS_WITH operator", () => {
    const role = evaluateRoleMappings(
      [
        { attribute: "email", operator: "STARTS_WITH", value: "admin", role: ADMIN, priority: 0 },
      ],
      { email: "admin@thorne.example" },
      STUDENT,
    );
    expect(role).toBe(ADMIN);
  });

  it("matches IN operator with comma-separated list", () => {
    const role = evaluateRoleMappings(
      [
        { attribute: "department", operator: "IN", value: "engineering, sales, ops", role: TEACHER, priority: 0 },
      ],
      { department: "sales" },
      STUDENT,
    );
    expect(role).toBe(TEACHER);
  });

  it("matches HAS_GROUP for array attribute", () => {
    const role = evaluateRoleMappings(
      [
        { attribute: "groups", operator: "HAS_GROUP", value: "ORG_ADMIN", role: ADMIN, priority: 0 },
      ],
      { groups: ["users", "ORG_ADMIN", "billing"] },
      STUDENT,
    );
    expect(role).toBe(ADMIN);
  });

  it("matches HAS_GROUP for single-string attribute", () => {
    const role = evaluateRoleMappings(
      [
        { attribute: "role", operator: "HAS_GROUP", value: "admin", role: ADMIN, priority: 0 },
      ],
      { role: "admin" },
      STUDENT,
    );
    expect(role).toBe(ADMIN);
  });

  it("respects priority ordering — highest priority wins", () => {
    const role = evaluateRoleMappings(
      [
        { attribute: "groups", operator: "HAS_GROUP", value: "X", role: STUDENT, priority: 1 },
        { attribute: "groups", operator: "HAS_GROUP", value: "X", role: ADMIN, priority: 10 },
      ],
      { groups: ["X"] },
      STUDENT,
    );
    expect(role).toBe(ADMIN);
  });

  it("skips rules with missing attributes", () => {
    const role = evaluateRoleMappings(
      [
        { attribute: "missing", operator: "EQUALS", value: "x", role: ADMIN, priority: 0 },
        { attribute: "department", operator: "EQUALS", value: "ops", role: TEACHER, priority: 0 },
      ],
      { department: "ops" },
      STUDENT,
    );
    expect(role).toBe(TEACHER);
  });

  it("returns defaultRole on unknown operator", () => {
    const role = evaluateRoleMappings(
      [
        { attribute: "x", operator: "WHO_KNOWS", value: "y", role: ADMIN, priority: 0 },
      ],
      { x: "y" },
      STUDENT,
    );
    expect(role).toBe(STUDENT);
  });

  it("treats null/undefined attribute values as no-match", () => {
    const role = evaluateRoleMappings(
      [
        { attribute: "groups", operator: "HAS_GROUP", value: "ADMIN", role: ADMIN, priority: 0 },
      ],
      { groups: null },
      STUDENT,
    );
    expect(role).toBe(STUDENT);
  });
});

describe("getRoleForSso", () => {
  it("returns the configured default role for OIDC providers", async () => {
    mockPrisma.ssoConfig.findUnique.mockResolvedValueOnce({
      protocol: "OIDC",
      defaultRole: TEACHER,
      roleMappings: [],
    });

    const role = await getRoleForSso({
      user: { id: "user_1" },
      provider: { providerId: "sso_oidc_1", organizationId: "org_1" },
      userInfo: {
        id: "oidc-user-1",
        email: "teacher@example.edu",
      },
    });

    expect(role).toBe(TEACHER);
  });

  it("still evaluates role mappings for SAML providers", async () => {
    mockPrisma.ssoConfig.findUnique.mockResolvedValueOnce({
      protocol: "SAML",
      defaultRole: STUDENT,
      roleMappings: [
        {
          attribute: "groups",
          operator: "HAS_GROUP",
          value: "teachers",
          role: TEACHER,
          priority: 1,
        },
      ],
    });

    const role = await getRoleForSso({
      user: { id: "user_1" },
      provider: { providerId: "sso_saml_1", organizationId: "org_1" },
      userInfo: {
        id: "saml-user-1",
        email: "teacher@example.edu",
        groups: ["teachers"],
      },
    });

    expect(role).toBe(TEACHER);
  });
});
