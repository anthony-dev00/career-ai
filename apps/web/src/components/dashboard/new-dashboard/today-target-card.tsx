"use client";

import Image from "next/image";
import Link from "next/link";

import type { TodayTargetInfo } from "@/lib/dashboard/new-dashboard-types";

interface TodayTargetCardProps {
  target: TodayTargetInfo;
}

export function TodayTargetCard({ target }: TodayTargetCardProps) {
  return (
    <div
      className="overflow-hidden rounded-[10px] border-[1.5px] border-(--marketing-blue-200) shadow-[0px_4px_40px_0px_rgba(78,113,232,0.15)]"
      style={{
        backgroundImage:
          "linear-gradient(170deg, var(--dashboard-card-bg) 41.6%, var(--dashboard-card-bg-pale) 96.8%)",
      }}
    >
      {/* Heading */}
      <div
        className="border-b border-(--marketing-border) p-4"
        style={{
          backgroundImage:
            "linear-gradient(177deg, var(--dashboard-card-bg) 41.6%, var(--dashboard-card-bg-pale) 96.8%)",
        }}
      >
        <div className="flex items-center gap-2">
          <div className="size-10 shrink-0">
            <Image
              src="/icons/vuesax/target-icon.svg"
              alt=""
              className="size-full"
            width={40} height={40} />
          </div>
          <h3 className="text-[20px] font-bold leading-7 tracking-[-0.4px] text-(--dashboard-heading)">
            Today&apos;s Target
          </h3>
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        <div className="flex flex-col gap-5">
          {/* Practice info */}
          <div className="flex items-center gap-3">
            {/* AI Icon */}
            <div className="flex size-18.5 shrink-0 items-center justify-center rounded-[10px] bg-(--marketing-blue-100) p-3">
              <Image
                src="/icons/vuesax/ai-sparkle-lg.svg"
                alt=""
                className="size-12.5"
              width={50} height={50} />
            </div>

            <div className="min-w-0 flex flex-col gap-2.5 overflow-hidden">
              <div className="flex flex-col gap-1.25">
                <p className="text-[14px] leading-5 text-slate-700">
                  Practice
                </p>
                <p className="truncate text-[20px] font-bold leading-7 tracking-[-0.4px] text-(--dashboard-blue)">
                  {target.practiceTitle}
                </p>
              </div>
              <div className="flex flex-col gap-1.25">
                <p className="text-[14px] leading-5 text-slate-700">
                  Next Recommendation
                </p>
                <p className="truncate text-[12px] leading-4.5 text-slate-700">
                  {target.nextRecommendation}
                </p>
              </div>
            </div>
          </div>

          {/* CTA */}
          <Link
            href={target.ctaHref}
            className="flex w-full items-center justify-center gap-1.5 rounded-[10px] border border-(--color-blue-primary) bg-linear-to-t from-(--color-blue-primary) to-(--dashboard-blue) px-4.75 py-2 text-[16px] text-blue-50 transition-opacity hover:opacity-90"
          >
            {target.ctaLabel}
            <Image
              src="/icons/vuesax/arrow-right-dashboard.svg"
              alt=""
              className="size-5"
            width={20} height={20} />
          </Link>
        </div>
      </div>
    </div>
  );
}
