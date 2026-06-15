import { describe, expect, it } from "vitest";
import {
  changeRoleSchema,
  changeStatusSchema,
  updateAssignmentsSchema,
  updateProfileSchema,
  changePasswordSchema,
} from "@/lib/admin/admins/schemas";

describe("changeRoleSchema", () => {
  it("accepts valid roles", () => {
    expect(changeRoleSchema.safeParse({ role: "ADMIN" }).success).toBe(true);
    expect(changeRoleSchema.safeParse({ role: "OWNER" }).success).toBe(true);
    expect(changeRoleSchema.safeParse({ role: "CONTENT_MANAGER" }).success).toBe(true);
    expect(changeRoleSchema.safeParse({ role: "ACCOUNT_MANAGER" }).success).toBe(true);
    expect(changeRoleSchema.safeParse({ role: "SUPPORT" }).success).toBe(true);
  });

  it("rejects unknown role", () => {
    expect(changeRoleSchema.safeParse({ role: "SUPERUSER" }).success).toBe(false);
  });

  it("rejects missing role", () => {
    expect(changeRoleSchema.safeParse({}).success).toBe(false);
  });
});

describe("changeStatusSchema", () => {
  it("accepts ACTIVE and DEACTIVATED", () => {
    expect(changeStatusSchema.safeParse({ status: "ACTIVE" }).success).toBe(true);
    expect(changeStatusSchema.safeParse({ status: "DEACTIVATED" }).success).toBe(true);
  });

  it("rejects unknown status", () => {
    expect(changeStatusSchema.safeParse({ status: "SUSPENDED" }).success).toBe(false);
  });

  it("rejects missing status", () => {
    expect(changeStatusSchema.safeParse({}).success).toBe(false);
  });
});

describe("updateAssignmentsSchema", () => {
  it("accepts empty array", () => {
    expect(updateAssignmentsSchema.safeParse({ organizationIds: [] }).success).toBe(true);
  });

  it("accepts array of strings", () => {
    expect(
      updateAssignmentsSchema.safeParse({ organizationIds: ["org-1", "org-2"] }).success,
    ).toBe(true);
  });

  it("rejects non-string items", () => {
    expect(
      updateAssignmentsSchema.safeParse({ organizationIds: [1, 2] }).success,
    ).toBe(false);
  });

  it("rejects empty strings", () => {
    expect(
      updateAssignmentsSchema.safeParse({ organizationIds: ["org-1", ""] }).success,
    ).toBe(false);
  });

  it("rejects missing field", () => {
    expect(updateAssignmentsSchema.safeParse({}).success).toBe(false);
  });
});

describe("updateProfileSchema", () => {
  it("accepts a valid name", () => {
    expect(updateProfileSchema.safeParse({ name: "Alice" }).success).toBe(true);
  });

  it("rejects empty string name", () => {
    expect(updateProfileSchema.safeParse({ name: "" }).success).toBe(false);
  });

  it("rejects whitespace-only name", () => {
    expect(updateProfileSchema.safeParse({ name: "   " }).success).toBe(false);
  });

  it("rejects missing name", () => {
    expect(updateProfileSchema.safeParse({}).success).toBe(false);
  });

  it("rejects name longer than 255 characters", () => {
    expect(updateProfileSchema.safeParse({ name: "a".repeat(256) }).success).toBe(false);
  });
});

describe("changePasswordSchema", () => {
  it("accepts valid passwords", () => {
    expect(
      changePasswordSchema.safeParse({ currentPassword: "old", newPassword: "newpass1" }).success,
    ).toBe(true);
  });

  it("rejects newPassword shorter than 8 characters", () => {
    expect(
      changePasswordSchema.safeParse({ currentPassword: "old", newPassword: "short" }).success,
    ).toBe(false);
  });

  it("rejects whitespace-only newPassword", () => {
    expect(
      changePasswordSchema.safeParse({
        currentPassword: "oldpass",
        newPassword: "        ",
      }).success,
    ).toBe(false);
  });

  it("rejects empty currentPassword", () => {
    expect(
      changePasswordSchema.safeParse({ currentPassword: "", newPassword: "newpass1" }).success,
    ).toBe(false);
  });

  it("rejects missing fields", () => {
    expect(changePasswordSchema.safeParse({}).success).toBe(false);
  });
});
