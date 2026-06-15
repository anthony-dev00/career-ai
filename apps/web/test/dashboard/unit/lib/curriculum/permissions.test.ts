import { describe, expect, it } from "vitest";

import {
  canInviteCurriculumRole,
  canManageCurriculumMembers,
  canUpdateCurriculumMemberRole,
} from "@/lib/curriculum/permissions";

describe("curriculum permissions", () => {
  it("allows only admins and teachers to access the manage area", () => {
    expect(canManageCurriculumMembers("ORG_ADMIN")).toBe(true);
    expect(canManageCurriculumMembers("TEACHER")).toBe(true);
    expect(canManageCurriculumMembers("STUDENT")).toBe(false);
  });

  it("limits invite targets by role", () => {
    expect(canInviteCurriculumRole("ORG_ADMIN", "STUDENT")).toBe(true);
    expect(canInviteCurriculumRole("ORG_ADMIN", "TEACHER")).toBe(true);
    expect(canInviteCurriculumRole("ORG_ADMIN", "ORG_ADMIN")).toBe(true);
    expect(canInviteCurriculumRole("TEACHER", "STUDENT")).toBe(true);
    expect(canInviteCurriculumRole("TEACHER", "TEACHER")).toBe(false);
    expect(canInviteCurriculumRole("STUDENT", "STUDENT")).toBe(false);
  });

  it("only lets admins change roles and never self-assign", () => {
    expect(canUpdateCurriculumMemberRole("ORG_ADMIN", "STUDENT")).toBe(true);
    expect(canUpdateCurriculumMemberRole("ORG_ADMIN", "ORG_ADMIN")).toBe(true);
    expect(canUpdateCurriculumMemberRole("ORG_ADMIN", "STUDENT", { isSelf: true })).toBe(false);
    expect(canUpdateCurriculumMemberRole("TEACHER", "STUDENT")).toBe(false);
    expect(canUpdateCurriculumMemberRole("STUDENT", "STUDENT")).toBe(false);
  });
});
