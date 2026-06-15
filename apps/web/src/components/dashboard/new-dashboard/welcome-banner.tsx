"use client";

import Image from "next/image";
import { Award, CalendarRange, Flame, HelpCircle, Sparkles } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import type {
  BannerStats,
  PathwayInfo,
} from "@/lib/dashboard/new-dashboard-types";
import { useTourReplay } from "@/components/tour/TourReplayContext";

interface WelcomeBannerProps {
  userName: string;
  userImage: string | null;
  pathway: PathwayInfo;
  bannerStats: BannerStats;
  emailVerified?: boolean;
}

interface StatProps {
  Icon: LucideIcon;
  num: string;
  label: string;
  highlight?: boolean;
  title?: string;
}

function Stat({ Icon, num, label, highlight, title }: StatProps) {
  return (
    <div
      title={title}
      className={`flex min-w-15 items-center gap-2 rounded-md px-2.5 py-1.5 transition-colors ${
        highlight ? "bg-white/20" : ""
      }`}
    >
      <Icon
        className="h-3.5 w-3.5 shrink-0 text-white/80"
        strokeWidth={2.25}
        aria-hidden="true"
      />
      <div className="text-left leading-none">
        <div className="text-[14px] font-bold leading-none text-white">
          {num}
        </div>
        <div className="mt-1 text-[10px] font-bold uppercase tracking-[0.06em] text-white/85">
          {label}
        </div>
      </div>
    </div>
  );
}

function formatPoints(value: number): string {
  if (value >= 1000) {
    const k = value / 1000;
    return `${k.toFixed(k >= 10 ? 0 : 1).replace(/\.0$/, "")}k`;
  }
  return value.toLocaleString();
}

export function WelcomeBanner({
  userName,
  userImage,
  pathway,
  bannerStats,
  emailVerified = false,
}: WelcomeBannerProps) {
  const { isDashboardTourActive, startDashboardTour } = useTourReplay();
  const firstName = (userName?.trim() || "User").split(" ")[0];
  const initial = firstName.charAt(0).toUpperCase();
  const subline = `${pathway.completedCount} of ${pathway.totalCount} steps · ${pathway.pct}% career readiness`;
  const streakIsHot = bannerStats.streakDays >= 3;

  const pills: StatProps[] = [
    {
      Icon: Flame,
      num: `${bannerStats.streakDays}d`,
      label: "Streak",
      highlight: streakIsHot,
      title: streakIsHot
        ? `You've practised ${bannerStats.streakDays} days in a row — keep it going!`
        : "Practise daily to build a streak",
    },
    {
      Icon: Sparkles,
      num: formatPoints(bannerStats.thornePoints),
      label: "Points",
      title: `${bannerStats.thornePoints.toLocaleString()} Thorne Points`,
    },
    {
      Icon: CalendarRange,
      num: String(bannerStats.weeklySessions),
      label: "This week",
      title: `${bannerStats.weeklySessions} sessions in the last 7 days`,
    },
    {
      Icon: Award,
      num: bannerStats.bestScore !== null ? String(bannerStats.bestScore) : "—",
      label: "Best score",
      title:
        bannerStats.bestScore !== null
          ? `Your highest module average is ${bannerStats.bestScore}`
          : "Complete a scored session to set a best score",
    },
  ];

  return (
    <section
      aria-label="Welcome"
      data-tour="header"
      className="relative overflow-hidden rounded-xl border border-white/10 px-4 py-3.5 shadow-[0_10px_30px_-12px_rgba(78,113,232,0.45)] md:px-5 md:py-4"
      style={{
        backgroundImage:
          "linear-gradient(135deg, var(--color-blue-700) 0%, var(--color-blue-primary) 45%, var(--color-violet-600) 100%)",
      }}
    >
      {/* Atmospheric highlights */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(circle at 18% 120%, rgba(255, 196, 84, 0.22), transparent 35%), radial-gradient(circle at 88% -20%, rgba(255, 255, 255, 0.18), transparent 40%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-white/5"
      />

      <div className="relative flex flex-wrap items-center gap-3 sm:flex-nowrap">
        {/* Avatar */}
        <div className="relative h-11 w-11 shrink-0 sm:h-12 sm:w-12">
          {userImage ? (
            <Image
              src={userImage}
              alt={firstName}
              fill
              sizes="48px"
              className="rounded-full border-2 border-white/40 object-cover"
            />
          ) : (
            <div
              className="flex h-full w-full items-center justify-center rounded-full border-2 border-white/40 text-[16px] font-bold text-amber-950"
              style={{
                backgroundImage:
                  "linear-gradient(135deg, var(--color-amber-300) 0%, var(--color-orange-400) 100%)",
              }}
            >
              {initial}
            </div>
          )}
          {emailVerified && (
            <span
              aria-hidden="true"
              className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full border-2 border-white bg-emerald-500"
            >
              <svg width="8" height="8" viewBox="0 0 8 8" fill="none">
                <path
                  d="M2 4l1.5 1.5L6 2.5"
                  stroke="white"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <span className="sr-only">Verified account</span>
            </span>
          )}
        </div>

        {/* Greeting + subline */}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[16px] font-bold leading-tight tracking-[-0.01em] text-white sm:text-[17px]">
            Welcome back, {firstName}
          </h1>
          <p className="mt-0.5 truncate text-[12px] leading-snug text-white/80">
            {subline}
          </p>
        </div>

        <button
          type="button"
          onClick={async () => {
            await startDashboardTour();
          }}
          disabled={isDashboardTourActive}
          className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-md border border-white/25 bg-white/15 px-2.5 text-[12px] font-bold text-white transition hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 disabled:cursor-not-allowed disabled:opacity-60"
          aria-label="Replay dashboard tour"
        >
          <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">
            {isDashboardTourActive ? "Tour running" : "Replay tour"}
          </span>
        </button>

        {/* Stats strip — desktop */}
        <div
          aria-label="At a glance"
          className="hidden shrink-0 items-stretch gap-0.5 rounded-lg border border-white/20 p-1 backdrop-blur-sm sm:flex"
          style={{ backgroundColor: "rgba(255,255,255,0.12)" }}
        >
          {pills.map((p) => (
            <Stat key={p.label} {...p} />
          ))}
        </div>
      </div>

      {/* Stats strip — mobile (wraps below greeting) */}
      <div
        aria-label="At a glance"
        className="relative mt-3 grid grid-cols-4 gap-0.5 rounded-lg border border-white/20 bg-white/10 p-1 sm:hidden"
      >
        {pills.map((p) => (
          <Stat key={p.label} {...p} />
        ))}
      </div>
    </section>
  );
}
