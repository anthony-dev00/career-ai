"use client";

import Link from "next/link";
import {
  FileText,
  Flame,
  MessageSquare,
  Mic,
  Monitor,
  Users,
} from "lucide-react";
import { Text, View } from "@instructure/ui";

import type {
  CurriculumOverviewContext,
  CurriculumOverviewUnit,
} from "@/lib/curriculum/types";

import { teacherInitials } from "./utils";

// Deterministic locale + timezone so SSR matches first client paint —
// avoids React hydration warnings on the "Up next" card.
const MONTH_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  timeZone: "UTC",
});
const WEEKDAY_FORMATTER = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  timeZone: "UTC",
});

interface ClassRailProps {
  context: CurriculumOverviewContext;
  units: CurriculumOverviewUnit[];
}

interface NextDeadline {
  unitName: string;
  date: Date;
  daysAway: number;
}

function pickNextDeadline(
  units: CurriculumOverviewUnit[],
): NextDeadline | null {
  const now = Date.now();
  let best: NextDeadline | null = null;
  for (const u of units) {
    if (!u.earliestIncompleteDueDate) continue;
    const date = new Date(u.earliestIncompleteDueDate);
    if (Number.isNaN(date.getTime())) continue;
    const daysAway = Math.round((date.getTime() - now) / 86_400_000);
    if (!best || date < best.date) {
      best = { unitName: u.name, date, daysAway };
    }
  }
  return best;
}

const TOOLS: ReadonlyArray<{
  label: string;
  href: string;
  Icon: typeof FileText;
  accent: string;
  accentBg: string;
}> = [
  {
    label: "Resume Builder",
    href: "/cv",
    Icon: FileText,
    accent: "#7C3AED",
    accentBg: "#F1ECFE",
  },
  {
    label: "Speech Coach",
    href: "/speech",
    Icon: Mic,
    accent: "#0E8A8A",
    accentBg: "#E0F4F4",
  },
  {
    label: "Work Sim",
    href: "/simulations",
    Icon: Monitor,
    accent: "#0E68B3",
    accentBg: "#E0EBF5",
  },
  {
    label: "AI Interview",
    href: "/interview",
    Icon: Users,
    accent: "#B45309",
    accentBg: "#FEF3C7",
  },
];

const WEEK_LETTERS = ["M", "T", "W", "T", "F", "S", "S"] as const;

function RailCard({
  title,
  trailing,
  className = "",
  children,
}: {
  title: string;
  trailing?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <View
      as="div"
      background="primary"
      borderWidth="small"
      borderColor="secondary"
      borderRadius="medium"
      padding="small medium"
      className={className}
    >
      <div className="mb-2.5 flex items-center justify-between">
        <Text
          size="x-small"
          weight="bold"
          transform="uppercase"
          letterSpacing="expanded"
          color="secondary"
        >
          {title}
        </Text>
        {trailing}
      </div>
      {children}
    </View>
  );
}

function UpNextCard({ units }: { units: CurriculumOverviewUnit[] }) {
  const deadline = pickNextDeadline(units);
  if (!deadline) {
    return (
      <RailCard title="Up next">
        <div className="text-[12px] text-neutral-500">
          No upcoming deadlines.
        </div>
      </RailCard>
    );
  }

  const monthLabel = MONTH_FORMATTER.format(deadline.date);
  const dayLabel = deadline.date.getUTCDate();
  const days = deadline.daysAway;
  const relative =
    days < 0
      ? `${Math.abs(days)} day${Math.abs(days) === 1 ? "" : "s"} overdue`
      : days === 0
        ? "Due today"
        : `In ${days} day${days === 1 ? "" : "s"}`;
  const weekday = WEEKDAY_FORMATTER.format(deadline.date);

  return (
    <RailCard
      title="Up next"
      trailing={
        <span className="text-[12px] text-[#0E68B3] opacity-60">
          Calendar →
        </span>
      }
    >
      <div className="flex items-center gap-3">
        <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded bg-[#E0EBF5] text-[#0E68B3]">
          <small className="text-[9px] font-bold uppercase leading-none tracking-[0.06em]">
            {monthLabel}
          </small>
          <strong className="text-[18px] font-bold leading-tight">
            {dayLabel}
          </strong>
        </div>
        <div className="min-w-0">
          <div className="truncate text-[13px] font-bold leading-snug text-[#2B3B45]">
            {deadline.unitName}
          </div>
          <div className="mt-px text-[11px] text-neutral-500">
            {relative} · {weekday}
          </div>
        </div>
      </div>
    </RailCard>
  );
}

function StreakCard() {
  const todayIndex = (new Date().getDay() + 6) % 7;
  const streakDays = 0;

  return (
    <RailCard
      title="Streak"
      trailing={
        <span className="text-[11px] text-neutral-500">Coming soon</span>
      }
    >
      <div className="flex items-center gap-3">
        <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded bg-[#FCE5D9] text-[#CF4A00]">
          <Flame className="h-6 w-6" />
        </span>
        <div>
          <div className="text-[24px] font-bold leading-none text-[#2B3B45]">
            {streakDays}
          </div>
          <div className="mt-1 text-[11px] font-bold uppercase tracking-[0.06em] text-neutral-500">
            day streak
          </div>
        </div>
      </div>
      <div className="mt-3 flex gap-0.75" aria-label="Activity this week">
        {WEEK_LETTERS.map((letter, i) => (
          <span
            key={i}
            className={`inline-flex h-4.5 w-4.5 flex-1 items-center justify-center rounded-sm text-[8px] font-bold uppercase ${
              i === todayIndex
                ? "bg-[#CF4A00] text-white shadow-[0_0_0_2px_#FCE5D9]"
                : "bg-neutral-200 text-neutral-500"
            }`}
          >
            {letter}
          </span>
        ))}
      </div>
    </RailCard>
  );
}

function InstructorCard({ teacherName }: { teacherName: string }) {
  return (
    <RailCard title="Your teacher">
      <div className="flex items-center gap-3">
        <span
          aria-hidden
          className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#F1ECFE] text-[16px] font-bold text-[#7C3AED]"
        >
          {teacherInitials(teacherName)}
        </span>
        <div className="min-w-0">
          <div className="truncate text-[13px] font-bold text-[#2B3B45]">
            {teacherName}
          </div>
          <div className="mt-px text-[11px] text-neutral-500">
            Replies within 24h
          </div>
        </div>
      </div>
      {/* Messaging UI is on the roadmap — keep the affordance visible so
          the design intent is communicated, but disable + label as
          "Coming soon" instead of leaving it as a dead click target. */}
      <button
        type="button"
        disabled
        aria-disabled="true"
        title="Messaging is coming soon"
        className="mt-2.5 flex w-full cursor-not-allowed items-center justify-center gap-1.5 rounded border border-neutral-200 bg-neutral-50 px-2.5 py-1.5 text-[12px] font-bold text-neutral-400"
      >
        <MessageSquare aria-hidden className="h-3 w-3" strokeWidth={2.5} />
        Send a message
        <span className="ml-1 rounded-full bg-neutral-200 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-neutral-500">
          Soon
        </span>
      </button>
    </RailCard>
  );
}

function ToolsCard() {
  return (
    <RailCard title="Tools">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-2 lg:grid-cols-4">
        {TOOLS.map((tool) => (
          <Link
            key={tool.label}
            href={tool.href}
            className="flex flex-col items-start gap-2 rounded border border-neutral-200 bg-white px-3 py-2.5 text-[#2B3B45] transition-colors hover:border-neutral-300 hover:bg-neutral-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 focus-visible:ring-offset-2"
          >
            <span
              aria-hidden
              className="inline-flex h-8 w-8 items-center justify-center rounded"
              style={{ backgroundColor: tool.accentBg, color: tool.accent }}
            >
              <tool.Icon className="h-4 w-4" />
            </span>
            <span className="text-[12px] font-bold leading-tight">
              {tool.label}
            </span>
          </Link>
        ))}
      </div>
    </RailCard>
  );
}

/**
 * Bento grid below the modules. At ≥md it lays out as a 4-column bento
 * with Tools spanning 2 columns so its inner quadrant breathes; the
 * Announcements slot (passed by the route) flows below as its own band.
 */
export function ClassRail({ context, units }: ClassRailProps) {
  if (context.kind !== "class") return null;

  return (
    <section
      aria-label="Class info"
      className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
    >
      <UpNextCard units={units} />
      <StreakCard />
      <InstructorCard teacherName={context.teacherName} />
      <div className="sm:col-span-2 lg:col-span-1">
        <ToolsCard />
      </div>
    </section>
  );
}
