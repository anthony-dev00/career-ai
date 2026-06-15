"use client";

import Image from "next/image";
import Link from "next/link";

import type { CareerPathInfo } from "@/lib/dashboard/new-dashboard-types";

interface CareerPathCardProps {
  careerPath: CareerPathInfo;
}

export function CareerPathCard({ careerPath }: CareerPathCardProps) {
  const completionPct = Math.max(0, Math.min(100, careerPath.completionPct));
  const isComplete = completionPct === 100;
  return (
    <div
      className="overflow-hidden rounded-[10px] border-[1.5px] border-(--marketing-blue-200) shadow-[0px_4px_40px_0px_rgba(78,113,232,0.15)]"
      style={{
        backgroundImage:
          "linear-gradient(169deg, var(--dashboard-card-bg) 41.6%, var(--dashboard-card-bg-pale) 96.8%)",
      }}
    >
      {/* Heading */}
      <div
        className="border-b border-(--marketing-border) p-4"
        style={{
          backgroundImage:
            "linear-gradient(176deg, var(--dashboard-card-bg) 41.6%, var(--dashboard-card-bg-pale) 96.8%)",
        }}
      >
        <div className="flex flex-col gap-1">
          <p className="bg-linear-to-b from-blue-600 to-(--color-blue-primary) bg-clip-text text-[28px] font-bold leading-9 tracking-[-0.56px] text-transparent">
            Your Career Path
          </p>
          <p className="bg-linear-to-b from-blue-600 to-(--color-blue-primary) bg-clip-text text-[28px] font-bold leading-9 tracking-[-0.56px] text-transparent">
            {(careerPath.role || null) ?? (careerPath.cluster || null) ?? "Explore Careers"}
          </p>
        </div>
      </div>

      {/* Content */}
      <div className="p-4">
        <div className="flex flex-col gap-4">
          {/* Progress badge */}
          <div
            className={
              isComplete
                ? "flex h-12 w-61.5 items-center overflow-hidden rounded-[10px] border border-green-500 bg-linear-to-b from-green-500 to-green-700 shadow-[0px_4px_40px_0px_rgba(34,197,94,0.25)]"
                : "flex h-12 w-61.5 items-center overflow-hidden rounded-[10px] border border-(--marketing-blue-200) bg-white shadow-[0px_4px_40px_0px_rgba(78,113,232,0.15)]"
            }
          >
            <div
              className={
                isComplete
                  ? "flex h-12 w-21.5 items-center justify-center rounded-l-[10px] bg-linear-to-b from-green-500 to-green-700"
                  : "flex h-12 w-21.5 items-center justify-center rounded-l-[10px] border-r border-green-500 bg-linear-to-b from-green-500 to-green-700"
              }
            >
              <span className="text-[20px] font-bold leading-7 text-white">
                {completionPct}%
              </span>
            </div>
            <span
              className={
                isComplete
                  ? "px-2.75 text-[18px] font-medium leading-6.5 text-white"
                  : "px-2.75 text-[18px] font-medium leading-6.5 text-slate-700"
              }
            >
              {isComplete ? "Complete" : "In Progress"}
            </span>
          </div>

          {/* Progress bar */}
          <div className="h-3 w-full overflow-hidden rounded-full bg-(--marketing-blue-200)">
            <div
              className="h-full rounded-full bg-linear-to-b from-green-500 to-green-700 transition-all duration-500"
              style={{ width: `${completionPct}%` }}
            />
          </div>

          {/* CTA */}
          <Link
            href="/portfolio"
            className="flex w-full items-center justify-center gap-1.5 rounded-[10px] border border-(--color-blue-primary) bg-linear-to-t from-(--color-blue-primary) to-(--dashboard-blue) px-4.75 py-2 text-[16px] text-blue-50 transition-opacity hover:opacity-90"
          >
            {careerPath.role ? "Edit Goals" : "Start Exploring"}
            <Image
              src="/icons/vuesax/arrow-right-dashboard.svg"
              alt=""
              className="size-5"
              width={20}
              height={20}
            />
          </Link>
        </div>
      </div>
    </div>
  );
}
