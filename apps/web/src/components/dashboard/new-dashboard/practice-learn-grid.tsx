"use client";

import type { ModuleCardInfo } from "@/lib/dashboard/new-dashboard-types";
import { ModuleCard } from "./module-card";

interface PracticeLearnGridProps {
  modules: ModuleCardInfo[];
}

export function PracticeLearnGrid({ modules }: PracticeLearnGridProps) {
  return (
    <div
      className="overflow-hidden rounded-[10px] border-[1.5px] border-(--marketing-blue-200) shadow-[0px_4px_40px_0px_rgba(78,113,232,0.15)]"
      style={{
        backgroundImage:
          "linear-gradient(165deg, var(--dashboard-card-bg) 41.6%, var(--dashboard-card-bg-pale) 96.8%)",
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
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/icons/vuesax/person-learn.svg"
              alt=""
              className="size-full"
            />
          </div>
          <h3 className="text-[20px] font-bold leading-7 tracking-[-0.4px] text-(--dashboard-heading)">
            Practice &amp; Learn
          </h3>
        </div>
      </div>

      {/* 2x2 Module Grid */}
        <div className="p-3.25">
          <div className="grid grid-cols-2 gap-2">
          {modules.map((mod) => (
            <ModuleCard key={mod.module} card={mod} />
          ))}
        </div>
      </div>
    </div>
  );
}
