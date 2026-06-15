"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import {
  Bell,
  BriefcaseBusiness,
  BotMessageSquare,
  Briefcase,
  ChevronDown,
  ClipboardList,
  FileSearch,
  FileText,
  FolderOpen,
  GraduationCap,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  MessageSquare,
  Mic,
  Route,
  Settings,
  Users,
} from "lucide-react";
import { signOut } from "@/lib/auth/client";
import { Avatar, ScreenReaderContent, Spinner } from "@instructure/ui";
import type {
  SidebarData,
  SidebarWeek,
} from "@/app/api/curriculum/classes/[classId]/sidebar/route";
import { curriculumClassIdFromPathname } from "@/lib/student/student-path";
import { CAREER_CLUSTERS } from "@/lib/career/types";

interface StudentSidebarProps {
  userName: string;
  userEmail: string;
  /** Optional avatar URL. When present the rail shows the photo instead of
      the generated initials. */
  userImage?: string | null;
  /** Pre-selected career cluster / role for the CareerSelector inside
      the course panel. Defaults to null (no preselection). */
  targetCluster?: string | null;
  targetRole?: string | null;
}

// ─── Color tokens ──────────────────────────────────────────────────────────
// Primary rail matches the Canvas reference screenshot: a deep near-black
// slate (#1F2933) rather than the lighter steel grey we previously had.
// const NAV_BG = "#1F2933";
const NAV_BG = `rgb(31, 41, 51)`;
const NAV_TEXT = "#C7CDD1";
const NAV_ACTIVE_BG = "rgba(255,255,255,0.15)";
const NAV_ACTIVE_TEXT = "#ffffff";
const NAV_ACTIVE_INDICATOR = "rgba(255,255,255,0.9)";

// ─── Global nav icon rail ──────────────────────────────────────────────────

interface NavItem {
  label: string;
  href: string;
  icon: React.ReactNode;
  isActive: (pathname: string) => boolean;
}

function GlobalNavItem({
  item,
  isActive,
}: {
  item: NavItem;
  isActive: boolean;
}) {
  return (
    <Link
      href={item.href}
      aria-label={item.label}
      aria-current={isActive ? "page" : undefined}
      title={item.label}
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 6,
        padding: "12px 4px",
        textDecoration: "none",
        color: isActive ? NAV_ACTIVE_TEXT : NAV_TEXT,
        background: isActive ? NAV_ACTIVE_BG : "transparent",
        borderLeft: isActive
          ? `3px solid ${NAV_ACTIVE_INDICATOR}`
          : "3px solid transparent",
        width: "100%",
        position: "relative",
        transition: "background 120ms ease, color 120ms ease",
        minHeight: 72,
      }}
    >
      <span
        style={{
          color: isActive ? NAV_ACTIVE_TEXT : NAV_TEXT,
          position: "relative",
          display: "inline-flex",
        }}
      >
        {item.icon}
      </span>
      <span
        style={{
          fontSize: 11,
          fontWeight: isActive ? 600 : 500,
          letterSpacing: "0.01em",
          textAlign: "center",
          lineHeight: 1.2,
          width: "100%",
        }}
      >
        {item.label}
      </span>
    </Link>
  );
}

/**
 * Global icon rail — every top-level destination lives here. The secondary
 * white panel only opens when the student is inside a class. This avoids the
 * duplicate-nav confusion the audit called out (training tools appearing in
 * both rails) and gives every tool a single, persistent home.
 */
const NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: <LayoutDashboard size={22} />,
    isActive: (p) => p === "/dashboard" || p.startsWith("/dashboard/"),
  },
  {
    label: "Pathway",
    href: "/curriculum",
    icon: <Route size={22} />,
    isActive: (p) => p.startsWith("/curriculum"),
  },
  {
    label: "Interview",
    href: "/interview",
    icon: <BotMessageSquare size={22} />,
    isActive: (p) => p === "/interview" || p.startsWith("/interview/"),
  },
  {
    label: "Speech",
    href: "/speech/coach",
    icon: <Mic size={22} />,
    isActive: (p) => p.startsWith("/speech"),
  },
  {
    label: "Simulations",
    href: "/simulations",
    icon: <BriefcaseBusiness size={22} />,
    isActive: (p) => p.startsWith("/simulations"),
  },
  {
    // "Resume Review" matches the secondary panel + /cv route copy.
    // Avoid the bare label "Resume" — it collides with the per-row
    // Resume action on /cv-builder/history (e2e: cv-builder-smoke).
    label: "Resume Review",
    href: "/cv",
    icon: <FileSearch size={22} />,
    isActive: (p) => p === "/cv" || p.startsWith("/cv/"),
  },
  {
    label: "Resume Builder",
    href: "/cv-builder",
    icon: <FileText size={22} />,
    isActive: (p) => p.startsWith("/cv-builder"),
  },
  {
    label: "Help",
    href: "/dashboard/help",
    icon: <HelpCircle size={22} />,
    isActive: (p) => p.startsWith("/dashboard/help"),
  },
  {
    label: "Portfolio",
    href: "/portfolio",
    icon: <Briefcase size={22} />,
    isActive: (p) => p === "/portfolio" || p.startsWith("/portfolio/"),
  },
];

// Primary rail is wider now since it carries every top-level destination
// (not just the three IA buckets). 80px fits a 22px icon + an 11px two-line
// label with comfortable touch padding.
export const GLOBAL_NAV_WIDTH = 80;

function GlobalNav({
  userName,
  userImage,
  pathname,
}: {
  userName: string;
  userImage?: string | null;
  pathname: string;
}) {
  return (
    <nav
      aria-label="Global navigation"
      style={{
        width: GLOBAL_NAV_WIDTH,
        minWidth: GLOBAL_NAV_WIDTH,
        background: NAV_BG,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        height: "100%",
        flexShrink: 0,
      }}
    >
      {/* Logo — slightly darker than the rail so the brand block is distinct
          without breaking the near-black palette from the reference. */}
      <div
        style={{
          width: GLOBAL_NAV_WIDTH,
          height: 64,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#171F26",
          flexShrink: 0,
        }}
      >
        <div style={{ position: "relative", width: 40, height: 40 }}>
          <Image
            src="/images/logo.png"
            alt="Thorne Consulting"
            fill
            sizes="40px"
            style={{ objectFit: "contain" }}
            priority
          />
        </div>
      </div>

      {/* User avatar */}
      <div
        style={{
          padding: "4px 0 8px",
          width: "100%",
          borderBottom: `1px solid rgba(255,255,255,0.08)`,
        }}
      >
        <Link
          href="/account"
          aria-label={`Account settings for ${userName}`}
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            gap: 2,
            padding: "8px 0",
            textDecoration: "none",
            width: "100%",
          }}
        >
          <Avatar
            name={userName}
            src={userImage ?? undefined}
            size="small"
          />
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: "#fff",
              maxWidth: 56,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {userName.split(" ")[0]}
          </span>
        </Link>
      </div>

      {/* Nav items */}
      <div style={{ width: "100%", flex: 1, overflowY: "auto" }}>
        {NAV_ITEMS.map((item) => (
          <GlobalNavItem
            key={item.href}
            item={item}
            isActive={item.isActive(pathname)}
          />
        ))}
      </div>

      {/* Sign out */}
      <SignOutButton />
    </nav>
  );
}

function SignOutButton() {
  const [isSigningOut, setIsSigningOut] = useState(false);

  const handleSignOut = async () => {
    setIsSigningOut(true);
    await signOut({ callbackUrl: "/" });
    setIsSigningOut(false);
  };

  return (
    <button
      type="button"
      onClick={handleSignOut}
      disabled={isSigningOut}
      aria-label={isSigningOut ? "Signing out" : "Sign out"}
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 4,
        padding: "10px 0",
        width: "100%",
        background: "transparent",
        border: "none",
        borderTop: "1px solid rgba(255,255,255,0.08)",
        cursor: isSigningOut ? "not-allowed" : "pointer",
        color: NAV_TEXT,
        opacity: isSigningOut ? 0.6 : 1,
      }}
    >
      <LogOut size={22} />
      <span
        style={{
          fontSize: 11,
          fontWeight: 500,
          letterSpacing: "0.01em",
          textAlign: "center",
          width: "100%",
        }}
      >
        {isSigningOut ? "Signing out" : "Sign out"}
      </span>
    </button>
  );
}

// ─── Course nav panel ──────────────────────────────────────────────────────

function SectionLabel({ label }: { label: string }) {
  return (
    <div
      role="heading"
      aria-level={3}
      style={{
        padding: "8px 16px 4px",
        fontSize: 11,
        fontWeight: 700,
        color: "#6B7280",
        textTransform: "uppercase",
        letterSpacing: "0.07em",
      }}
    >
      {label}
    </div>
  );
}

function NavLink({
  href,
  label,
  isActive,
  icon,
  disabled,
  indent,
}: {
  href: string;
  label: string;
  isActive?: boolean;
  icon?: React.ReactNode;
  disabled?: boolean;
  indent?: boolean;
}) {
  const inner = (
    <div
      style={{
        padding: indent ? "5px 16px 5px 28px" : "7px 16px",
        fontSize: 13,
        // Reference Canvas sidebar shows clickable items in Canvas-blue
        // (#0070D2) and slightly deeper (#005AB5) when active. Disabled
        // "Soon" rows stay muted gray so they read as not-yet-available.
        color: disabled ? "#9CA3AF" : isActive ? "#005AB5" : "#0070D2",
        fontWeight: isActive ? 600 : 400,
        background: isActive ? "#E6F1FB" : "transparent",
        borderLeft: isActive ? "2px solid #005AB5" : "2px solid transparent",
        display: "flex",
        alignItems: "center",
        gap: 8,
        cursor: disabled ? "not-allowed" : "pointer",
      }}
    >
      {icon && (
        <span
          aria-hidden="true"
          style={{
            color: disabled ? "#9CA3AF" : isActive ? "#005AB5" : "#0070D2",
            flexShrink: 0,
          }}
        >
          {icon}
        </span>
      )}
      <span>{label}</span>
      {disabled && (
        <span style={{ fontSize: 11, color: "#9CA3AF", marginLeft: "auto" }}>
          Soon
        </span>
      )}
    </div>
  );

  if (disabled) {
    return (
      <div role="link" aria-disabled="true" tabIndex={0}>
        {inner}
      </div>
    );
  }
  return (
    <Link
      href={href}
      style={{ textDecoration: "none", display: "block" }}
      aria-current={isActive ? "page" : undefined}
    >
      {inner}
    </Link>
  );
}

// ── Week status icons ───────────────────────────────────────────────────────

function CheckIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <circle cx="8" cy="8" r="7" stroke="#00AC18" strokeWidth="1.5" />
      <path
        d="M5 8l2 2 4-4"
        stroke="#00AC18"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function LockIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden>
      <rect
        x="2"
        y="6"
        width="10"
        height="7"
        rx="1.5"
        stroke="#9CA3AF"
        strokeWidth="1.3"
      />
      <path
        d="M4.5 6V4.5a2.5 2.5 0 0 1 5 0V6"
        stroke="#9CA3AF"
        strokeWidth="1.3"
        strokeLinecap="round"
      />
    </svg>
  );
}

function CircleIcon({ active }: { active?: boolean }) {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
      <circle
        cx="8"
        cy="8"
        r="6.5"
        stroke={active ? "#005AB5" : "#C7CDD1"}
        strokeWidth="1.4"
      />
    </svg>
  );
}

function WeekItem({
  week,
  classId,
  currentWeekId,
}: {
  week: SidebarWeek;
  classId: string;
  currentWeekId: string | null;
}) {
  const isCurrent = currentWeekId === week.id;
  const href = `/curriculum/classes/${classId}/weeks/${week.id}`;

  const statusIcon = week.isLocked ? (
    <LockIcon />
  ) : week.isCompleted ? (
    <CheckIcon />
  ) : (
    <CircleIcon active={isCurrent} />
  );

  const statusText = week.isLocked
    ? "Locked. "
    : week.isCompleted
      ? "Completed. "
      : "In progress. ";

  const inner = (
    <div
      aria-disabled={week.isLocked ? true : undefined}
      style={{
        display: "flex",
        alignItems: "flex-start",
        gap: 8,
        padding: "6px 16px 6px 32px",
        background: isCurrent ? "#E6F1FB" : "transparent",
        borderLeft: isCurrent ? "2px solid #005AB5" : "2px solid transparent",
        cursor: week.isLocked ? "not-allowed" : "pointer",
      }}
    >
      <ScreenReaderContent>{statusText}</ScreenReaderContent>
      <span style={{ marginTop: 2, flexShrink: 0 }}>{statusIcon}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            fontSize: 13,
            color: week.isLocked
              ? "#9CA3AF"
              : isCurrent
                ? "#005AB5"
                : "#374151",
            fontWeight: isCurrent ? 600 : 400,
            lineHeight: 1.35,
            wordBreak: "break-word",
          }}
        >
          {week.title}
        </div>
        <div
          aria-label={`${week.completedLessons} of ${week.totalLessons} lessons completed`}
          style={{ fontSize: 11, color: "#6B7280", marginTop: 1 }}
        >
          {week.completedLessons}/{week.totalLessons}
        </div>
      </div>
    </div>
  );

  if (week.isLocked) return <li>{inner}</li>;
  return (
    <li>
      <Link
        href={href}
        style={{ textDecoration: "none", display: "block" }}
        aria-current={isCurrent ? "page" : undefined}
      >
        {inner}
      </Link>
    </li>
  );
}

// ─── Training tools sub-links ──────────────────────────────────────────────

type TrainingLink = {
  label: string;
  href: string;
  icon: React.ReactNode;
  isActive: (pathname: string) => boolean;
};

const TRAINING_LINKS: TrainingLink[] = [
  {
    label: "Mock Interview",
    href: "/interview",
    icon: <BotMessageSquare size={14} />,
    isActive: (p) => p === "/interview" || p.startsWith("/interview/"),
  },
  {
    label: "Speech Coach",
    href: "/speech/coach",
    icon: <Mic size={14} />,
    isActive: (p) => p === "/speech/coach" || p.startsWith("/speech/coach/"),
  },
  {
    label: "Career Simulation",
    href: "/simulations",
    icon: <BriefcaseBusiness size={14} />,
    isActive: (p) => p === "/simulations" || p.startsWith("/simulations/"),
  },
  {
    // /cv is the Resume Review (upload + AI analysis) route; guard against
    // /cv-builder which would otherwise satisfy a naive startsWith("/cv") check.
    label: "Resume Review",
    href: "/cv",
    icon: <FileSearch size={14} />,
    isActive: (p) => p === "/cv" || p.startsWith("/cv/"),
  },
  {
    // /cv-builder is the from-scratch wizard (THO-308). Renamed from "CV
    // Builder" to "Resume Builder" so the sidebar uses one consistent term.
    label: "Resume Builder",
    href: "/cv-builder",
    icon: <FileText size={14} />,
    isActive: (p) => p === "/cv-builder" || p.startsWith("/cv-builder/"),
  },
];

// ─── Career selector widget ────────────────────────────────────────────────

function CareerSelector({
  initialCluster,
  initialRole,
}: {
  initialCluster: string | null;
  initialRole: string | null;
}) {
  const [cluster, setCluster] = useState(initialCluster ?? "");
  const [role, setRole] = useState(initialRole ?? "");
  const [roles, setRoles] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!cluster) { setRoles([]); return; }
    fetch(`/api/career/search?cluster=${encodeURIComponent(cluster)}&limit=100`)
      .then((r) => r.ok ? r.json() : { careers: [] })
      .then((d: { careers: { title: string }[] }) => setRoles((d.careers ?? []).map((c) => c.title)))
      .catch(() => setRoles([]));
  }, [cluster]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const save = async () => {
    setSaving(true);
    await fetch("/api/user/career-target", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ targetCluster: cluster || null, targetRole: role || null }),
    }).catch(() => null);
    setSaving(false);
    setOpen(false);
  };

  const displayLabel = role || cluster || "Set career target";

  return (
    <div ref={ref} style={{ padding: "8px 12px", borderBottom: "1px solid #F3F4F6" }}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 6,
          padding: "6px 10px",
          background: open ? "#E8F5FC" : "#F9FAFB",
          border: "1px solid #E5E7EB",
          borderRadius: 6,
          cursor: "pointer",
          fontSize: 12,
          color: cluster ? "#111827" : "#6B7280",
          fontWeight: cluster ? 500 : 400,
        }}
        aria-expanded={open}
        aria-label="Select career target"
      >
        <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
          <Briefcase size={12} style={{ flexShrink: 0, color: "#0770A3" }} />
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {displayLabel}
          </span>
        </span>
        <ChevronDown size={12} style={{ flexShrink: 0, transform: open ? "rotate(180deg)" : "none", transition: "transform 0.15s" }} />
      </button>

      {open && (
        <div
          style={{
            marginTop: 4,
            padding: 10,
            background: "#fff",
            border: "1px solid #E5E7EB",
            borderRadius: 6,
            boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
          }}
        >
          <label style={{ display: "block", fontSize: 11, fontWeight: 600, color: "#6B7280", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.05em" }}>
            Career cluster
          </label>
          <select
            value={cluster}
            onChange={(e) => { setCluster(e.target.value); setRole(""); }}
            style={{ width: "100%", fontSize: 12, padding: "5px 8px", border: "1px solid #D1D5DB", borderRadius: 4, marginBottom: 8, background: "#fff" }}
          >
            <option value="">Select cluster…</option>
            {CAREER_CLUSTERS.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>

          <label style={{ display: "block", fontSize: 11, fontWeight: 600, color: "#6B7280", marginBottom: 4, textTransform: "uppercase", letterSpacing: "0.05em" }}>
            Job role
          </label>
          {roles.length > 0 ? (
            <select
              value={role}
              onChange={(e) => setRole(e.target.value)}
              style={{ width: "100%", fontSize: 12, padding: "5px 8px", border: "1px solid #D1D5DB", borderRadius: 4, marginBottom: 8, background: "#fff" }}
            >
              <option value="">Select role…</option>
              {roles.map((r) => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          ) : (
            <input
              type="text"
              value={role}
              onChange={(e) => setRole(e.target.value)}
              placeholder={cluster ? "Type a role…" : "Select a cluster first"}
              disabled={!cluster}
              style={{ width: "100%", fontSize: 12, padding: "5px 8px", border: "1px solid #D1D5DB", borderRadius: 4, marginBottom: 8, boxSizing: "border-box", background: cluster ? "#fff" : "#F9FAFB" }}
            />
          )}

          <button
            type="button"
            onClick={save}
            disabled={saving || !cluster}
            style={{
              width: "100%",
              padding: "6px 0",
              background: saving || !cluster ? "#E5E7EB" : "#0770A3",
              color: saving || !cluster ? "#9CA3AF" : "#fff",
              border: "none",
              borderRadius: 4,
              fontSize: 12,
              fontWeight: 600,
              cursor: saving || !cluster ? "not-allowed" : "pointer",
            }}
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Portfolio panel ───────────────────────────────────────────────────────

function PortfolioNav({ pathname }: { pathname: string }) {
  return (
    <nav aria-label="Portfolio navigation" style={{ flex: 1, overflowY: "auto" }}>
      <div style={{ padding: "8px 0" }}>
        <NavLink
          href="/portfolio"
          label="My Portfolio"
          icon={<Briefcase size={14} />}
          isActive={pathname === "/portfolio"}
        />
      </div>
    </nav>
  );
}

// ─── General state panel (no active course) ─────────────────────────────────

function GeneralNav({
  pathname,
  targetCluster,
  targetRole,
}: {
  pathname: string;
  targetCluster: string | null;
  targetRole: string | null;
}) {
  return (
    <nav aria-label="Main navigation" style={{ flex: 1, overflowY: "auto" }}>
      <CareerSelector initialCluster={targetCluster} initialRole={targetRole} />

      <div style={{ padding: "8px 0", borderBottom: "1px solid #F3F4F6" }}>
        <NavLink
          href="/dashboard"
          label="Dashboard"
          icon={<LayoutDashboard size={14} />}
          isActive={
            pathname === "/dashboard" || pathname.startsWith("/dashboard/")
          }
        />
        <NavLink
          href="/curriculum"
          label="Learning Pathway"
          icon={<Route size={14} />}
          isActive={pathname.startsWith("/curriculum")}
        />
        <NavLink
          href="/portfolio"
          label="Portfolio"
          icon={<Briefcase size={14} />}
          isActive={
            pathname === "/portfolio" || pathname.startsWith("/portfolio/")
          }
        />
      </div>

      <div style={{ padding: "8px 0", borderBottom: "1px solid #F3F4F6" }}>
        <SectionLabel label="Training Center" />
        {TRAINING_LINKS.map((l) => (
          <NavLink
            key={l.href}
            href={l.href}
            label={l.label}
            icon={l.icon}
            isActive={l.isActive(pathname)}
            indent
          />
        ))}
      </div>

      <div style={{ padding: "8px 0" }}>
        <SectionLabel label="More" />
        <NavLink
          href="/dashboard/help"
          label="Help"
          icon={<HelpCircle size={14} />}
          isActive={pathname.startsWith("/dashboard/help")}
          indent
        />
        <NavLink
          href="#"
          label="Success Tools"
          icon={<HelpCircle size={14} />}
          disabled
          indent
        />
        <NavLink
          href="#"
          label="Support Center"
          icon={<HelpCircle size={14} />}
          disabled
          indent
        />
      </div>
    </nav>
  );
}

// ─── Course state panel (active class) ─────────────────────────────────────

function CourseNav({
  classId,
  pathname,
}: {
  classId: string;
  pathname: string;
}) {
  const [data, setData] = useState<SidebarData | null>(null);
  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const currentWeekId = (() => {
    const weekMatch = pathname.match(/\/weeks\/([^/]+)/);
    if (weekMatch) return weekMatch[1];
    const lessonId = pathname.match(/\/lessons\/([^/]+)/)?.[1];
    if (lessonId && data) {
      return data.weeks.find((w) => w.lessonIds.includes(lessonId))?.id ?? null;
    }
    return null;
  })();

  const isHomeActive =
    pathname === `/curriculum/classes/${classId}` ||
    pathname.startsWith(`/curriculum/classes/${classId}/units`);

  const isModulesActive =
    pathname.includes(`/curriculum/classes/${classId}/weeks`) ||
    pathname.includes(`/curriculum/classes/${classId}/lessons`);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/curriculum/classes/${classId}/sidebar`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        setData(d);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, [classId]);

  return (
    <nav
      aria-label="Course navigation"
      style={{
        flex: 1,
        overflowY: "auto",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Class header */}
      {data ? (
        <div
          style={{
            padding: "16px 16px 10px",
            borderBottom: "1px solid #E5E7EB",
          }}
        >
          <Link
            href={`/curriculum/classes/${classId}`}
            style={{ textDecoration: "none" }}
          >
            <div
              style={{
                fontSize: 15,
                fontWeight: 700,
                color: "#111827",
                lineHeight: 1.3,
              }}
            >
              {data.className}
            </div>
          </Link>
          {data.subtitle && (
            <div style={{ fontSize: 12, color: "#6B7280", marginTop: 2 }}>
              {data.subtitle}
            </div>
          )}
        </div>
      ) : (
        <div
          style={{
            padding: "16px 16px 10px",
            borderBottom: "1px solid #E5E7EB",
          }}
        >
          {loading && mounted && (
            <Spinner renderTitle="Loading" size="x-small" />
          )}
        </div>
      )}

      {/* Home + Announcements */}
      <div style={{ padding: "4px 0", borderBottom: "1px solid #F3F4F6" }}>
        <NavLink
          href={`/curriculum/classes/${classId}`}
          label="Home"
          icon={<Route size={14} />}
          isActive={isHomeActive}
        />
        <NavLink
          href="#"
          label="Announcements"
          icon={<Bell size={14} />}
          disabled
        />
      </div>

      {/* Modules */}
      <div
        style={{
          padding: "4px 0",
          borderBottom: "1px solid #F3F4F6",
          flex: "0 0 auto",
        }}
      >
        <div
          role="heading"
          aria-level={3}
          style={{
            padding: "7px 16px",
            fontSize: 13,
            fontWeight: 700,
            color: isModulesActive ? "#005AB5" : "#111827",
            borderLeft: isModulesActive
              ? "2px solid #005AB5"
              : "2px solid transparent",
          }}
        >
          Modules
        </div>

        {loading && !data && mounted ? (
          <div style={{ padding: "8px 16px" }}>
            <Spinner renderTitle="Loading modules" size="x-small" />
          </div>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {data?.weeks.map((week) => (
              <WeekItem
                key={week.id}
                week={week}
                classId={classId}
                currentWeekId={currentWeekId}
              />
            ))}
          </ul>
        )}
      </div>

      {/* Training Tools */}
      <div style={{ padding: "8px 0", borderBottom: "1px solid #F3F4F6" }}>
        <SectionLabel label="Training Tools" />
        {TRAINING_LINKS.map((l) => (
          <NavLink
            key={l.href}
            href={l.href}
            label={l.label}
            icon={l.icon}
            isActive={l.isActive(pathname)}
            indent
          />
        ))}
      </div>

      {/* Canvas-like course links */}
      <div style={{ padding: "4px 0", borderBottom: "1px solid #F3F4F6" }}>
        <NavLink
          href="#"
          label="Grades"
          icon={<GraduationCap size={14} />}
          disabled
        />
        <NavLink href="#" label="People" icon={<Users size={14} />} disabled />
        <NavLink
          href="#"
          label="Files"
          icon={<FolderOpen size={14} />}
          disabled
        />
        <NavLink
          href="#"
          label="Rubrics"
          icon={<ClipboardList size={14} />}
          disabled
        />
        <NavLink
          href="#"
          label="Discussions"
          icon={<MessageSquare size={14} />}
          disabled
        />
        <NavLink
          href="#"
          label="Settings"
          icon={<Settings size={14} />}
          disabled
        />
      </div>

      {/* Back to curriculum */}
      <div style={{ padding: "8px 0" }}>
        <NavLink href="/curriculum" label="All Courses" isActive={false} />
      </div>
    </nav>
  );
}

// ─── White panel wrapper ───────────────────────────────────────────────────

function CoursePanel({
  classId,
  pathname,
  targetCluster,
  targetRole,
}: {
  classId: string | null;
  pathname: string;
  targetCluster: string | null;
  targetRole: string | null;
}) {
  const isPortfolio = pathname === "/portfolio" || pathname.startsWith("/portfolio/");

  return (
    <div
      data-tour="sidebar"
      style={{
        width: 220,
        minWidth: 220,
        background: "#fff",
        borderRight: "1px solid #E5E7EB",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        overflowY: "hidden",
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: "14px 16px 10px",
          borderBottom: "1px solid #E5E7EB",
          flexShrink: 0,
        }}
      >
        <p
          role="heading"
          aria-level={2}
          style={{ fontSize: 16, fontWeight: 700, color: "#111827", margin: 0 }}
        >
          ThorneAI LMS
        </p>
      </div>

      {/* Body */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          display: "flex",
          flexDirection: "column",
        }}
      >
        {classId ? (
          <CourseNav classId={classId} pathname={pathname} />
        ) : isPortfolio ? (
          <PortfolioNav pathname={pathname} />
        ) : (
          <GeneralNav pathname={pathname} targetCluster={targetCluster} targetRole={targetRole} />
        )}
      </div>
    </div>
  );
}

// ─── Main export ───────────────────────────────────────────────────────────

export function StudentSidebar({
  userName,
  userEmail,
  userImage,
  targetCluster = null,
  targetRole = null,
}: StudentSidebarProps) {
  const pathname = usePathname();
  const classId = curriculumClassIdFromPathname(pathname);

  return (
    <>
      <ScreenReaderContent>
        Logged in as {userName} ({userEmail})
      </ScreenReaderContent>
      <div style={{ display: "flex", flexDirection: "row", height: "100%" }}>
        <GlobalNav
          userName={userName}
          userImage={userImage}
          pathname={pathname}
        />
        {/*
         * Secondary white panel appears only when a class is open. Outside a
         * class, the primary rail is the only nav so every destination has a
         * single home and there is no duplication. `targetCluster` /
         * `targetRole` flow through so the CareerSelector inside the panel
         * shows the student's pre-selected career when present.
         */}
        {classId ? (
          <CoursePanel
            classId={classId}
            pathname={pathname}
            targetCluster={targetCluster}
            targetRole={targetRole}
          />
        ) : null}
      </div>
    </>
  );
}
