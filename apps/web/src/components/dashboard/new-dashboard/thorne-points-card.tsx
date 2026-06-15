"use client";

import Image from "next/image";
import type { CreditSummary } from "@/lib/dashboard/new-dashboard-types";

interface ThornePointsCardProps {
  creditSummary: CreditSummary;
}

// Badge colors use module-specific palette values (green/red/amber/blue) that have
// no single semantic token — kept as Tailwind color keywords resolved at build time.
const MODULE_BADGES = [
  {
    key: "cv",
    label: "Resume Review",
    iconSrc: "/icons/vuesax/document-text.svg",
    iconSize: 30,
    borderColor: "#22c55e", // green-500
    gradient: "linear-gradient(180deg, #22c55e 0%, #15803d 100%)",
    ribbonLeft: "/images/dashboard/ribbon-green-left.svg",
    ribbonRight: "/images/dashboard/ribbon-green-right.svg",
  },
  {
    key: "speech",
    label: "Speech Coach",
    iconSrc: "/icons/vuesax/microphone-2.svg",
    iconSize: 35,
    borderColor: "#ef4444", // red-500
    gradient: "linear-gradient(180deg, #ef4444 0%, #991b1b 100%)",
    ribbonLeft: "/images/dashboard/ribbon-red-left.svg",
    ribbonRight: "/images/dashboard/ribbon-red-right.svg",
  },
  {
    key: "simulation",
    label: "Work Simulation",
    iconSrc: "/icons/vuesax/task-square.svg",
    iconSize: 30,
    borderColor: "#b08516", // amber-dark
    gradient:
      "linear-gradient(90deg, rgba(0,0,0,0.2) 0%, rgba(0,0,0,0.2) 100%), linear-gradient(180deg, #fbbf24 0%, #8a680f 100%)",
    ribbonLeft: "/images/dashboard/ribbon-yellow-left.svg",
    ribbonRight: "/images/dashboard/ribbon-yellow-right.svg",
  },
  {
    key: "interview",
    label: "AI Interview",
    iconSrc: "/icons/vuesax/support.svg",
    iconSize: 30,
    borderColor: "#3b82f6", // blue-500
    gradient: "linear-gradient(180deg, #2563eb 0%, #1e3a8a 100%)",
    ribbonLeft: "/images/dashboard/ribbon-blue-left.svg",
    ribbonRight: "/images/dashboard/ribbon-blue-right.svg",
  },
] as const;

export function ThornePointsCard({ creditSummary }: ThornePointsCardProps) {
  return (
    <div
      className="overflow-hidden rounded-[10px] border-[1.5px] border-(--marketing-blue-200) shadow-[0px_4px_40px_0px_rgba(78,113,232,0.15)]"
      style={{
        backgroundImage:
          "linear-gradient(176deg, var(--dashboard-card-bg) 41.6%, var(--dashboard-card-bg-pale) 96.8%)",
      }}
    >
      {/* Heading */}
      <div
        className="flex items-center justify-between border-b border-(--marketing-border) p-4"
        style={{
          backgroundImage:
            "linear-gradient(178deg, var(--dashboard-card-bg) 41.6%, var(--dashboard-card-bg-pale) 96.8%)",
        }}
      >
        <div className="flex items-center gap-2">
          <div className="size-10 shrink-0">
            <Image
              src="/icons/vuesax/flash.svg"
              alt=""
              className="size-full"
            width={20} height={20} />
          </div>
          <h3 className="text-[20px] font-bold leading-7 tracking-[-0.4px] text-(--dashboard-heading)">
            Thorne Points
          </h3>
        </div>
        <div className="flex items-center gap-1.25">
          <Image
            src="/icons/vuesax/heart-gem.svg"
            alt=""
            className="size-8 shrink-0"
          width={32} height={32} />
          <span className="text-[24px] font-bold leading-8 tracking-[-0.48px]">
            <span className="text-(--dashboard-amber-dark)">
              {creditSummary.balance.toLocaleString()}{" "}
            </span>
            <span className="text-(--dashboard-blue)">TP</span>
          </span>
        </div>
      </div>

      {/* Module badges */}
      <div className="overflow-visible p-4 pt-0">
        <div className="flex items-start justify-center gap-2.5">
          {MODULE_BADGES.map((mod) => (
            <div
              key={mod.key}
              aria-label={`${mod.label} module badge`}
              className="relative flex h-22.5 w-22.5 shrink-0 flex-col items-center justify-start"
            >
              {/* Circular icon badge */}
              <div
                className="relative z-10 flex size-14.75 items-center justify-center rounded-full border-[1.2px]"
                style={{ borderColor: mod.borderColor }}
              >
                <div
                  className="absolute inset-0 rounded-full"
                  style={{ background: mod.gradient }}
                />
                <div className="absolute inset-0 rounded-full shadow-[inset_0px_4px_4px_0px_rgba(0,0,0,0.25)]" />
                <Image
                  src={mod.iconSrc}
                  alt=""
                  aria-hidden="true"
                  className="relative z-10"
                  style={{
                    width: mod.iconSize,
                    height: mod.iconSize,
                  }}
                width={mod.iconSize} height={mod.iconSize} />
                {/* Sparkle decorations on badge — purely decorative */}
                <Image
                  src="/icons/vuesax/sparkle-btn-white.svg"
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute -right-0.5 -top-0.5 size-1.25 opacity-50"
                width={5} height={5} />
                <Image
                  src="/icons/vuesax/sparkle-btn-white.svg"
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-0.5 -top-0.5 size-1.25 opacity-50"
                width={5} height={5} />
                <Image
                  src="/icons/vuesax/sparkle-btn-white.svg"
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute left-1.25 -top-1.5 size-1.5 opacity-40"
                width={6} height={6} />
              </div>

              {/* Ribbon tails — decorative */}
              <Image
                src={mod.ribbonLeft}
                alt=""
                aria-hidden="true"
                className="absolute left-0 top-12.5 h-9 w-9.75"
              width={39} height={36} />
              <Image
                src={mod.ribbonRight}
                alt=""
                aria-hidden="true"
                className="absolute right-0 top-12.5 h-9 w-9.75 -scale-y-100 rotate-180"
              width={39} height={36} />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
