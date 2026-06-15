"use client";

import Image from "next/image";
import Link from "next/link";

import type { ActivityType, ModuleCardInfo } from "@/lib/dashboard/new-dashboard-types";

interface ModuleCardProps {
  card: ModuleCardInfo;
}

type ModuleConfig = {
  label: string;
  borderClass: string;
  bgStyle: string;
  iconBgClass: string;
  iconSrc: string;
};

const MODULE_CONFIG: Record<ActivityType, ModuleConfig> = {
  cv: {
    label: "Resume Review",
    borderClass: "border-green-500",
    bgStyle: "linear-gradient(180deg, #22c55e 0%, #15803d 100%)",
    iconBgClass: "from-green-500 to-green-700",
    iconSrc: "/icons/vuesax/document-text.svg",
  },
  speech: {
    label: "Speech Coach",
    borderClass: "border-red-500",
    bgStyle: "linear-gradient(180deg, #ef4444 0%, #991b1b 100%)",
    iconBgClass: "from-red-500 to-red-900",
    iconSrc: "/icons/vuesax/microphone-2.svg",
  },
  simulation: {
    label: "Work Simulation",
    borderClass: "border-(--dashboard-amber-dark)",
    bgStyle:
      "linear-gradient(90deg, rgba(0,0,0,0.2) 0%, rgba(0,0,0,0.2) 100%), linear-gradient(180deg, var(--dashboard-amber) 0%, var(--dashboard-amber-dark) 100%)",
    iconBgClass: "from-(--dashboard-amber) to-(--dashboard-amber-dark)",
    iconSrc: "/icons/vuesax/task-square.svg",
  },
  interview: {
    label: "AI Interview",
    borderClass: "border-blue-500",
    bgStyle: "linear-gradient(180deg, var(--color-blue-600) 0%, var(--color-blue-primary) 100%)",
    iconBgClass: "from-blue-600 to-(--color-blue-primary)",
    iconSrc: "/icons/vuesax/support.svg",
  },
} as const;

export function ModuleCard({ card }: ModuleCardProps) {
  const config = MODULE_CONFIG[card.module];
  if (!config) return null;

  const hasData = card.sessionCount > 0;

  return (
    <Link
      href={card.href}
      className={`group relative flex flex-col items-center justify-center overflow-hidden rounded-[17px] border ${config.borderClass} p-2.5 transition-all hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2`}
      style={{
        minHeight: "136px",
        backgroundImage: config.bgStyle,
      }}
    >
      {/* Circular icon container */}
      <div
        className={`relative flex size-12.5 items-center justify-center rounded-4xl bg-linear-to-b ${config.iconBgClass}`}
      >
        <div className="absolute inset-0 rounded-[inherit] shadow-[inset_0px_2px_2px_0px_rgba(0,0,0,0.25)]" />
        <Image src={config.iconSrc} alt="" className="relative size-8.75" width={35} height={35} />
      </div>

      {/* Label */}
      <p className="relative mt-2.25 text-center text-[17px] font-bold leading-5.75 tracking-[-0.34px] text-white">
        {config.label}
      </p>

      {/* Stats */}
      <p className="relative mt-0.5 text-center text-[11px] font-medium leading-4 text-white/70">
        {hasData
          ? `${card.sessionCount} session${card.sessionCount !== 1 ? "s" : ""}${card.avgScore !== null && Number.isFinite(card.avgScore) ? ` · ${Math.round(card.avgScore)}%` : ""}`
          : "Not started"}
      </p>
    </Link>
  );
}
