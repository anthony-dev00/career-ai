"use client";

import Image from "next/image";
import Link from "next/link";

import type { CoachTip } from "@/lib/dashboard/new-dashboard-types";

interface CoachTipCardProps {
  tip: CoachTip;
}

export function CoachTipCard({ tip }: CoachTipCardProps) {
  return (
    <div className="relative overflow-hidden rounded-[10px] border-[1.5px] border-(--marketing-blue-200) bg-linear-to-t from-(--color-blue-primary) to-(--dashboard-blue) p-4 shadow-[0px_4px_40px_0px_rgba(78,113,232,0.25)]">
      {/* Heading */}
      <div className="flex items-center gap-2">
        <div className="size-10 shrink-0">
          <Image
            src="/icons/vuesax/sparkle-btn-white.svg"
            alt=""
            className="size-full"
            width={40}
            height={40}
          />
        </div>
        <h3 className="text-[20px] font-bold leading-7 tracking-[-0.4px] text-white">
          Coach Tip
        </h3>
      </div>

      {/* Divider */}
      <div className="my-4 h-px w-full bg-white/10" />

      {/* Body text */}
      <div className="flex flex-col gap-3.75 text-[14px] leading-6 text-white">
        <p className="w-full">{tip.heading}</p>
        <p className="w-full">{tip.body}</p>
      </div>

      {/* CTA — gold button */}
      <Link
        href={tip.ctaHref}
        className="mt-4 flex w-full items-center justify-center gap-1.5 rounded-[10px] border border-(--dashboard-amber-dark) px-4.75 py-2 text-[16px] text-(--marketing-cream) transition-opacity hover:opacity-90"
        style={{
          backgroundImage:
            "linear-gradient(180deg, var(--dashboard-amber) 0%, var(--color-gold-primary) 100%)",
        }}
      >
        {tip.ctaLabel}
        <Image
          src="/icons/vuesax/arrow-right-dashboard.svg"
          alt=""
          className="size-5"
          width={20}
          height={20}
        />
      </Link>

      {/* Sparkle decorations */}
      {[
        { className: "pointer-events-none absolute right-10 top-[17px] size-3 opacity-30", width: 12, height: 12 },
        { className: "pointer-events-none absolute right-25 top-[51px] size-2.5 opacity-25", width: 10, height: 10 },
        { className: "pointer-events-none absolute right-15 bottom-[50px] size-2 opacity-20", width: 8, height: 8 },
        { className: "pointer-events-none absolute right-[170px] top-12 size-2 opacity-20", width: 8, height: 8 },
      ].map((s, i) => (
        <Image
          key={i}
          src="/icons/vuesax/sparkle-btn-white.svg"
          alt=""
          className={s.className}
          width={s.width}
          height={s.height}
        />
      ))}
    </div>
  );
}
