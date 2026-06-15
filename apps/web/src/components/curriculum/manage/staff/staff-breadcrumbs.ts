import type { StaffBreadcrumb } from "./StaffPageHeader";
import { STAFF_MANAGE_BASE } from "./staff-nav";

const CLASSES_HREF = `${STAFF_MANAGE_BASE}/classes`;

/** Breadcrumb trail: Manage → current page (resource-oriented). */
export function manageTrail(currentPageLabel: string): StaffBreadcrumb[] {
  return [
    { href: STAFF_MANAGE_BASE, label: "Manage" },
    { label: currentPageLabel },
  ];
}

/** Class dashboard (detail): Manage → Classes → class name (current). */
export function classDetailBreadcrumbs(
  className: string,
): StaffBreadcrumb[] {
  return [
    { href: STAFF_MANAGE_BASE, label: "Manage" },
    { href: CLASSES_HREF, label: "Classes" },
    { label: className },
  ];
}

/** Reports sub-page: Manage → Reports → sub-page. */
export function reportsTrail(subLabel: string): StaffBreadcrumb[] {
  return [
    { href: STAFF_MANAGE_BASE, label: "Manage" },
    { href: `${STAFF_MANAGE_BASE}/reports`, label: "Reports" },
    { label: subLabel },
  ];
}

/** Analytics sub-page: Manage → Analytics → sub-page. */
export function analyticsTrail(subLabel: string): StaffBreadcrumb[] {
  return [
    { href: STAFF_MANAGE_BASE, label: "Manage" },
    { href: `${STAFF_MANAGE_BASE}/analytics`, label: "Analytics" },
    { label: subLabel },
  ];
}

/** Members sub-page: Manage → Members → sub-page. */
export function membersTrail(subLabel: string): StaffBreadcrumb[] {
  return [
    { href: STAFF_MANAGE_BASE, label: "Manage" },
    { href: `${STAFF_MANAGE_BASE}/members`, label: "Members" },
    { label: subLabel },
  ];
}

/**
 * Nested class route: Manage → Classes → class (link to dashboard) → tail (current).
 */
export function classNestedBreadcrumbs(
  classId: string,
  className: string,
  tailLabel: string,
): StaffBreadcrumb[] {
  return [
    { href: STAFF_MANAGE_BASE, label: "Manage" },
    { href: CLASSES_HREF, label: "Classes" },
    { href: `${CLASSES_HREF}/${classId}`, label: className },
    { label: tailLabel },
  ];
}
