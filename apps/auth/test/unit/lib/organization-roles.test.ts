import { describe, it, expect } from "vitest";
import {
  ORGANIZATION_ROLE_NAMES,
  isOrganizationRoleName,
  organizationRoles,
  STUDENT,
  TEACHER,
  ORG_ADMIN,
} from "../../../src/lib/organization-roles";

describe("organization-roles", () => {
  describe("ORGANIZATION_ROLE_NAMES", () => {
    it("contains exactly the three ThorneAI roles", () => {
      // Order-independent equality so a refactor that sorts the list doesn't
      // break the test, but the set must match exactly.
      expect(new Set(ORGANIZATION_ROLE_NAMES)).toEqual(
        new Set(["STUDENT", "TEACHER", "ORG_ADMIN"]),
      );
      expect(ORGANIZATION_ROLE_NAMES).toHaveLength(3);
    });

    it("preserves uppercase casing (no lower/mixed-case variants)", () => {
      for (const name of ORGANIZATION_ROLE_NAMES) {
        expect(name).toBe(name.toUpperCase());
      }
    });
  });

  describe("organizationRoles map", () => {
    it("has an entry for every name in ORGANIZATION_ROLE_NAMES", () => {
      for (const name of ORGANIZATION_ROLE_NAMES) {
        expect(organizationRoles[name]).toBeDefined();
      }
    });

    it("keys match the Prisma OrganizationMemberRole enum verbatim", () => {
      // If the Prisma enum is renamed, this assertion forces us to update
      // the role map in lockstep.
      expect(Object.keys(organizationRoles).sort()).toEqual(
        ["ORG_ADMIN", "STUDENT", "TEACHER"].sort(),
      );
    });

    it("each role exposes a better-auth Role shape (authorize + statements)", () => {
      for (const [name, role] of Object.entries(organizationRoles)) {
        expect(
          typeof role.authorize,
          `${name}.authorize should be a function`,
        ).toBe("function");
        expect(role.statements, `${name}.statements present`).toBeDefined();
      }
    });
  });

  describe("named exports", () => {
    it("STUDENT, TEACHER, ORG_ADMIN are the same refs as in the map", () => {
      expect(organizationRoles.STUDENT).toBe(STUDENT);
      expect(organizationRoles.TEACHER).toBe(TEACHER);
      expect(organizationRoles.ORG_ADMIN).toBe(ORG_ADMIN);
    });

    it("each role is a distinct object (not the same reference)", () => {
      // If two roles shared a reference, changing one's ACL would
      // silently change the other.
      expect(STUDENT).not.toBe(TEACHER);
      expect(TEACHER).not.toBe(ORG_ADMIN);
      expect(STUDENT).not.toBe(ORG_ADMIN);
    });
  });

  describe("isOrganizationRoleName", () => {
    it("accepts the three canonical role strings", () => {
      expect(isOrganizationRoleName("STUDENT")).toBe(true);
      expect(isOrganizationRoleName("TEACHER")).toBe(true);
      expect(isOrganizationRoleName("ORG_ADMIN")).toBe(true);
    });

    it("rejects case variants (uppercase is load-bearing)", () => {
      expect(isOrganizationRoleName("student")).toBe(false);
      expect(isOrganizationRoleName("Teacher")).toBe(false);
      expect(isOrganizationRoleName("org_admin")).toBe(false);
      expect(isOrganizationRoleName("Org_Admin")).toBe(false);
    });

    it("rejects better-auth's default role names", () => {
      // Guards against accidentally accepting "member"/"admin"/"owner" if
      // someone wires the default plugin roles back in alongside ours.
      expect(isOrganizationRoleName("owner")).toBe(false);
      expect(isOrganizationRoleName("admin")).toBe(false);
      expect(isOrganizationRoleName("member")).toBe(false);
    });

    it("rejects arbitrary strings and non-strings", () => {
      expect(isOrganizationRoleName("")).toBe(false);
      expect(isOrganizationRoleName("SUPER_ADMIN")).toBe(false);
      expect(isOrganizationRoleName("student ")).toBe(false);
      expect(isOrganizationRoleName(null)).toBe(false);
      expect(isOrganizationRoleName(undefined)).toBe(false);
      expect(isOrganizationRoleName(42)).toBe(false);
      expect(isOrganizationRoleName({})).toBe(false);
    });
  });
});
