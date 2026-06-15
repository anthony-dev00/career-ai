"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  TrendingUp,
  UserPlus,
  Users,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useSession, signOut } from "@/lib/auth/client";
import { cn } from "@/lib/utils";
import {
  ORG_ADMIN_NAV,
  isStaffNavActive,
  STAFF_MANAGE_BASE,
} from "./staff-nav";
import type { ClassWidgetSummary, TeacherClassSummary } from "@/lib/curriculum/types";

// ─── Shared prop type ─────────────────────────────────────────────────────────

export interface PrimaryStaffSidebarProps {
  role: "ORG_ADMIN" | "TEACHER";
  initialClasses?: TeacherClassSummary[];
}

// ─── ORG_ADMIN: original dark icon-rail (unchanged) ──────────────────────────

function OrgAdminSidebar() {
  const pathname = usePathname() ?? "";
  const [expanded, setExpanded] = useState(true);
  const items = ORG_ADMIN_NAV;

  return (
    <aside
      aria-label="Main manage navigation"
      className={cn(
        "hidden shrink-0 flex-col bg-slate-900 transition-[width] duration-200 ease-in-out lg:flex",
        expanded ? "w-52" : "w-14",
      )}
    >
      <TooltipProvider delayDuration={200}>
        <nav className="flex flex-1 flex-col gap-1 px-1.5 py-3">
          {items.map((item) => {
            const Icon = item.icon;
            const active = isStaffNavActive(pathname, item.href, item.exact);

            const linkContent = (
              <Link
                href={item.href}
                aria-label={item.label}
                className={cn(
                  "flex h-10 items-center gap-3 rounded-lg px-2.5 transition-colors",
                  expanded ? "w-full" : "w-10 justify-center",
                  active
                    ? "bg-white/15 text-white"
                    : "text-slate-400 hover:bg-white/10 hover:text-white",
                )}
              >
                <Icon className="h-5 w-5 shrink-0" aria-hidden />
                {expanded && (
                  <span className="truncate text-sm font-medium text-white">
                    {item.label}
                  </span>
                )}
              </Link>
            );

            if (expanded) return <div key={item.href}>{linkContent}</div>;

            return (
              <Tooltip key={item.href}>
                <TooltipTrigger asChild>{linkContent}</TooltipTrigger>
                <TooltipContent side="right" sideOffset={8}>
                  {item.label}
                </TooltipContent>
              </Tooltip>
            );
          })}
        </nav>

        {/* Collapse / expand toggle */}
        <div className="border-t border-slate-700 px-1.5 py-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                aria-label={expanded ? "Collapse navigation" : "Expand navigation"}
                className={cn(
                  "flex h-10 items-center gap-3 rounded-lg px-2.5 text-slate-400 transition-colors hover:bg-white/10 hover:text-white",
                  expanded ? "w-full" : "w-10 justify-center",
                )}
              >
                {expanded ? (
                  <>
                    <PanelLeftClose className="h-5 w-5 shrink-0" aria-hidden />
                    <span className="truncate text-sm font-medium">Collapse</span>
                  </>
                ) : (
                  <PanelLeftOpen className="h-5 w-5 shrink-0" aria-hidden />
                )}
              </button>
            </TooltipTrigger>
            {!expanded && (
              <TooltipContent side="right" sideOffset={8}>
                Expand navigation
              </TooltipContent>
            )}
          </Tooltip>
        </div>
      </TooltipProvider>
    </aside>
  );
}

// ─── TEACHER: new light sidebar ───────────────────────────────────────────────

interface SidebarStats {
  classCount: number;
  totalStudents: number | null;
  needsAttentionCount: number | null;
  className: string | null;
  curriculumName: string | null;
}

interface NavItem {
  label: string;
  href: string;
  icon: React.ElementType;
  exact?: boolean;
  badgeKey?: keyof SidebarStats;
  badgeAlert?: boolean;
}

const TEACHER_MANAGE_ITEMS: NavItem[] = [
  { label: "Overview",       href: STAFF_MANAGE_BASE,                       icon: LayoutDashboard, exact: true },
  { label: "Members",        href: `${STAFF_MANAGE_BASE}/members`,           icon: Users,           exact: true, badgeKey: "totalStudents" },
  { label: "Invite Members", href: `${STAFF_MANAGE_BASE}/members/invite`,    icon: UserPlus },
  { label: "Classes",        href: `${STAFF_MANAGE_BASE}/classes`,           icon: GraduationCap,   badgeKey: "classCount" },
];

const TEACHER_INSIGHTS_ITEMS: NavItem[] = [
  { label: "Analytics",       href: `${STAFF_MANAGE_BASE}/analytics`,             icon: TrendingUp },
  { label: "Journals",        href: `${STAFF_MANAGE_BASE}/journals`,              icon: BookOpen },
  { label: "Needs attention", href: `${STAFF_MANAGE_BASE}/analytics/at-risk`,     icon: AlertTriangle, badgeKey: "needsAttentionCount", badgeAlert: true },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return name.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[1]![0]!).toUpperCase();
}

function TeacherSidebar({ initialClasses }: { initialClasses?: TeacherClassSummary[] }) {
  const pathname = usePathname() ?? "";
  const searchParams = useSearchParams();
  const router = useRouter();
  const { data: sessionData } = useSession();

  const classId = searchParams?.get("classId") ?? null;

  const [stats, setStats] = useState<SidebarStats>({
    classCount: 0,
    totalStudents: null,
    needsAttentionCount: null,
    className: null,
    curriculumName: null,
  });

  // Populate class count + current class name — from the server prop when available,
  // falling back to a client-side fetch when rendered outside the manage layout.
  useEffect(() => {
    if (initialClasses) {
      setStats((prev) => ({ ...prev, classCount: initialClasses.length }));
      if (classId) {
        const cls = initialClasses.find((c) => c.id === classId);
        if (cls) {
          setStats((prev) => ({
            ...prev,
            className: cls.name ?? null,
            curriculumName: cls.curriculumName ?? null,
          }));
        }
      }
      return;
    }
    const load = async () => {
      try {
        const res = await fetch("/api/curriculum/classes");
        if (!res.ok) return;
        const { data } = await res.json();
        if (!Array.isArray(data)) return;
        setStats((prev) => ({ ...prev, classCount: data.length }));
        if (classId) {
          const cls = data.find((c: { id: string }) => c.id === classId);
          if (cls) {
            setStats((prev) => ({
              ...prev,
              className: cls.name ?? null,
              curriculumName:
                cls.curriculum?.templateName ?? cls.curriculumName ?? null,
            }));
          }
        }
      } catch {
        // silently ignore
      }
    };
    load();
  }, [classId, initialClasses]);

  // Fetch class-specific stats (student count, attention count) when classId changes
  useEffect(() => {
    if (!classId) {
      setStats((prev) => ({
        ...prev,
        totalStudents: null,
        needsAttentionCount: null,
        className: null,
        curriculumName: null,
      }));
      return;
    }
    const load = async () => {
      try {
        const res = await fetch(
          `/api/curriculum/classes/${classId}/teacher/summary`,
        );
        if (!res.ok) return;
        const data: ClassWidgetSummary = await res.json();
        setStats((prev) => ({
          ...prev,
          totalStudents: data.totalStudents ?? null,
          needsAttentionCount: data.studentsNeedingAttentionCount ?? null,
        }));
      } catch {
        // silently ignore
      }
    };
    load();
  }, [classId]);

  const userName = sessionData?.user?.name ?? "";
  const userEmail = sessionData?.user?.email ?? "";
  const userInitials = userName ? getInitials(userName) : "?";

  const renderNavItem = (item: NavItem) => {
    const Icon = item.icon;
    const active = isStaffNavActive(pathname, item.href, item.exact);
    const badgeVal = item.badgeKey ? stats[item.badgeKey] : null;
    const showBadge =
      typeof badgeVal === "number" && badgeVal > 0;

    return (
      <Link
        key={item.href}
        href={item.href}
        className={cn(
          "flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm transition-colors",
          active
            ? "bg-accent font-semibold text-foreground"
            : "font-medium text-foreground/70 hover:bg-accent hover:text-foreground",
        )}
      >
        <Icon className="h-4 w-4 shrink-0" aria-hidden />
        <span className="flex-1 truncate">{item.label}</span>
        {showBadge && (
          <span
            className={cn(
              "ml-auto inline-flex min-w-[18px] items-center justify-center rounded-full px-1.5 text-[10px] font-semibold leading-4",
              item.badgeAlert
                ? "bg-destructive text-white"
                : "border border-border bg-background text-muted-foreground",
            )}
          >
            {badgeVal as number}
          </span>
        )}
      </Link>
    );
  };

  return (
    <aside
      aria-label="Main manage navigation"
      className="hidden w-[260px] shrink-0 flex-col border-r border-border bg-background lg:flex"
    >
      {/* Brand header */}
      <div className="flex h-[60px] items-center gap-2.5 border-b border-border px-5">
        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-foreground text-[13px] font-bold text-background">
          C
        </span>
        <span className="text-sm font-semibold tracking-tight">
          Career Readiness
        </span>
      </div>

      {/* Class switcher */}
      {classId && stats.className && (
        <button
          type="button"
          onClick={() => router.push(`${STAFF_MANAGE_BASE}/classes`)}
          className="mx-3 mt-3 flex items-center gap-2.5 rounded-md border border-border bg-background px-3 py-2.5 text-left transition-colors hover:bg-accent"
        >
          <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-blue-400 to-purple-500 text-[11px] font-semibold text-white">
            {getInitials(stats.className)}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-[13px] font-semibold leading-tight">
              {stats.className}
            </p>
            <p className="truncate text-[11px] text-muted-foreground">
              {[
                stats.curriculumName,
                stats.totalStudents !== null
                  ? `${stats.totalStudents} student${stats.totalStudents !== 1 ? "s" : ""}`
                  : null,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <span className="flex shrink-0 flex-col text-muted-foreground">
            <ChevronUp className="h-3 w-3" />
            <ChevronDown className="h-3 w-3" />
          </span>
        </button>
      )}

      {/* Nav groups */}
      <nav className="flex flex-1 flex-col gap-4 overflow-y-auto px-3 py-3">
        <div>
          <p className="mb-1 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Manage
          </p>
          <div className="flex flex-col gap-0.5">
            {TEACHER_MANAGE_ITEMS.map(renderNavItem)}
          </div>
        </div>

        <div>
          <p className="mb-1 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            Insights
          </p>
          <div className="flex flex-col gap-0.5">
            {TEACHER_INSIGHTS_ITEMS.map(renderNavItem)}
          </div>
        </div>
      </nav>

      {/* User footer */}
      <div className="flex items-center gap-2.5 border-t border-border px-4 py-3">
        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold">
          {userInitials}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[13px] font-semibold leading-tight">
            {userName || "—"}
          </p>
          <p className="truncate text-[11px] text-muted-foreground">
            {userEmail}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              aria-label="Account options"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            >
              <MoreHorizontal className="h-4 w-4" />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="end" className="w-44">
            <DropdownMenuItem asChild>
              <Link href="/account" className="flex items-center gap-2">
                <Settings className="h-4 w-4" />
                Account settings
              </Link>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="flex items-center gap-2 text-destructive focus:text-destructive"
              onClick={() => void signOut({ callbackUrl: "/" })}
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </aside>
  );
}

// ─── Public export ────────────────────────────────────────────────────────────

export function PrimaryStaffSidebar({ role, initialClasses }: PrimaryStaffSidebarProps) {
  if (role === "ORG_ADMIN") return <OrgAdminSidebar />;
  return <TeacherSidebar initialClasses={initialClasses} />;
}
