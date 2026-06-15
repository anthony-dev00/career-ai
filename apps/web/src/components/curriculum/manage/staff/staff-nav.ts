import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  BookOpen,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  Library,
  Settings,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";

/** Base path for teacher / org admin curriculum management. */
export const STAFF_MANAGE_BASE = "/curriculum/manage";

export type StaffNavItem = { label: string; href: string; icon: LucideIcon; exact?: boolean };
export type SecondaryNavItem = { label: string; href: string; exact?: boolean };

// ---------------------------------------------------------------------------
// Primary (icon rail) nav items per role
// ---------------------------------------------------------------------------

export const ORG_ADMIN_NAV: StaffNavItem[] = [
  { label: "Overview",        href: STAFF_MANAGE_BASE,                         icon: LayoutDashboard },
  { label: "Members",         href: `${STAFF_MANAGE_BASE}/members`,             icon: Users,           exact: true },
  { label: "Invite Members",  href: `${STAFF_MANAGE_BASE}/members/invite`,      icon: UserPlus        },
  { label: "Classes",         href: `${STAFF_MANAGE_BASE}/classes`,             icon: GraduationCap   },
  { label: "Reports",         href: `${STAFF_MANAGE_BASE}/reports`,             icon: BarChart3       },
  { label: "Analytics",       href: `${STAFF_MANAGE_BASE}/analytics`,           icon: TrendingUp      },
  { label: "Activity",        href: `${STAFF_MANAGE_BASE}/activity`,            icon: ClipboardList   },
  { label: "Library",         href: `${STAFF_MANAGE_BASE}/subscriptions`,       icon: Library         },
  { label: "Settings",        href: `${STAFF_MANAGE_BASE}/settings`,            icon: Settings        },
];

export const TEACHER_NAV: StaffNavItem[] = [
  { label: "Overview",       href: STAFF_MANAGE_BASE,                          icon: LayoutDashboard },
  { label: "Members",        href: `${STAFF_MANAGE_BASE}/members`,              icon: Users,           exact: true },
  { label: "Invite Members", href: `${STAFF_MANAGE_BASE}/members/invite`,       icon: UserPlus        },
  { label: "Classes",        href: `${STAFF_MANAGE_BASE}/classes`,              icon: GraduationCap   },
  { label: "Analytics",      href: `${STAFF_MANAGE_BASE}/analytics`,            icon: TrendingUp      },
  { label: "Journals",       href: `${STAFF_MANAGE_BASE}/journals`,             icon: BookOpen        },
];

// ---------------------------------------------------------------------------
// Secondary (context panel) nav per section
// ---------------------------------------------------------------------------

export function getSecondaryNav(
  section: string,
  role: "ORG_ADMIN" | "TEACHER",
  classId?: string,
): SecondaryNavItem[] | null {
  const b = STAFF_MANAGE_BASE;

  switch (section) {
    case "members":
      return [
        { label: "All Members",    href: `${b}/members` },
        { label: "Pending Invites", href: `${b}/members?tab=pending` },
      ];

    case "classes":
      if (!classId) return null;
      return [
        { label: "Overview",  href: `${b}/classes/${classId}`,          exact: true },
        { label: "Students",  href: `${b}/classes/${classId}/students` },
        { label: "Plans",     href: `${b}/classes/${classId}/plans` },
        ...(role === "TEACHER"
          ? [{ label: "Journals", href: `${b}/classes/${classId}/journals` }]
          : []),
      ];

    case "reports":
      return [
        ...(role === "ORG_ADMIN"
          ? [{ label: "Overview", href: `${b}/reports/overview` }]
          : []),
        { label: "Completion",     href: `${b}/reports/completion` },
        { label: "Scores",         href: `${b}/reports/scores` },
        { label: "At-Risk",        href: `${b}/reports/at-risk` },
        { label: "TEKS Coverage",  href: `${b}/reports/teks` },
        { label: "Custom Report",  href: `${b}/reports/custom` },
      ];

    case "analytics":
      return [
        { label: "Overview",    href: `${b}/analytics/overview` },
        { label: "Classes",     href: `${b}/analytics/classes` },
        ...(role === "ORG_ADMIN"
          ? [{ label: "Teachers", href: `${b}/analytics/teachers` }]
          : []),
        { label: "Students",    href: `${b}/analytics/students` },
        { label: "Assessments", href: `${b}/analytics/assessments` },
        { label: "Engagement",  href: `${b}/analytics/engagement` },
        { label: "At-Risk",     href: `${b}/analytics/at-risk` },
        ...(role === "ORG_ADMIN"
          ? [{ label: "Credits", href: `${b}/analytics/credits` }]
          : []),
      ];

    case "subscriptions":
      return [
        { label: "Available",   href: `${b}/subscriptions` },
        { label: "Subscribed",  href: `${b}/subscriptions?tab=subscribed` },
      ];

    case "settings":
      return [
        { label: "Organization", href: `${b}/settings` },
        { label: "Billing",      href: `${b}/settings?tab=billing` },
      ];

    // overview, activity, journals — no secondary panel
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Derive the current top-level section key from the pathname. */
export function getActiveSection(pathname: string): string {
  const rel = pathname.replace(STAFF_MANAGE_BASE, "").replace(/^\//, "");
  if (!rel) return "overview";
  const first = rel.split("/")[0];
  // "subscriptions" maps to the "subscriptions" section (Library nav item)
  return first || "overview";
}

/** Extract [classId] from a pathname like /curriculum/manage/classes/{id}/... */
export function getClassIdFromPathname(pathname: string): string | undefined {
  return pathname.match(/\/classes\/([^/]+)/)?.[1];
}

/**
 * Whether `pathname` should highlight the sidebar link for `href`.
 * Overview matches exactly; all others match prefix unless `exact` is true.
 */
export function isStaffNavActive(pathname: string, href: string, exact?: boolean): boolean {
  // Strip query strings for comparison
  const cleanHref = href.split("?")[0];

  if (cleanHref === STAFF_MANAGE_BASE) {
    return (
      pathname === STAFF_MANAGE_BASE || pathname === `${STAFF_MANAGE_BASE}/`
    );
  }

  const normalized =
    pathname.endsWith("/") && pathname.length > 1
      ? pathname.slice(0, -1)
      : pathname;

  if (exact) return normalized === cleanHref;
  return normalized === cleanHref || normalized.startsWith(`${cleanHref}/`);
}
