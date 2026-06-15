import { describe, expect, it } from "vitest";

import {
  classDetailBreadcrumbs,
  classNestedBreadcrumbs,
} from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { isStaffNavActive, STAFF_MANAGE_BASE } from "@/components/curriculum/manage/staff/staff-nav";

describe("isStaffNavActive", () => {
  it("matches overview route exactly only for manage base", () => {
    expect(isStaffNavActive("/curriculum/manage", STAFF_MANAGE_BASE)).toBe(true);
    expect(isStaffNavActive("/curriculum/manage/", STAFF_MANAGE_BASE)).toBe(true);
    expect(isStaffNavActive("/curriculum/manage/members", STAFF_MANAGE_BASE)).toBe(false);
  });

  it("matches nested routes for resource hrefs", () => {
    expect(isStaffNavActive("/curriculum/manage/classes", "/curriculum/manage/classes")).toBe(true);
    expect(isStaffNavActive("/curriculum/manage/classes/abc", "/curriculum/manage/classes")).toBe(
      true,
    );
    expect(isStaffNavActive("/curriculum/manage/members", "/curriculum/manage/classes")).toBe(
      false,
    );
  });
});

describe("class breadcrumbs", () => {
  it("classDetailBreadcrumbs ends with class name only", () => {
    const bc = classDetailBreadcrumbs("Algebra I");
    expect(bc).toHaveLength(3);
    expect(bc[2]?.label).toBe("Algebra I");
    expect(bc[2]?.href).toBeUndefined();
  });

  it("classNestedBreadcrumbs links class segment to dashboard", () => {
    const bc = classNestedBreadcrumbs("c1", "Algebra I", "Students");
    expect(bc).toHaveLength(4);
    expect(bc[2]?.href).toBe("/curriculum/manage/classes/c1");
    expect(bc[3]?.label).toBe("Students");
  });
});
