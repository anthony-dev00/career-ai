import type { ReactNode } from "react";
import { Sparkles } from "lucide-react";

type Props = {
  title?: string;
  children: ReactNode;
};

export function CoachAlert({ title = "Coach Tip", children }: Props) {
  return (
    <aside className="flex gap-2.5 rounded-lg border border-blue-200 bg-blue-50/60 p-3">
      <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-linear-to-b from-[#2563eb] to-[#1e3a8a]">
        <Sparkles className="size-3 text-[#fbbf24]" aria-hidden="true" />
      </span>
      <div className="flex flex-col gap-0.5">
        <p className="text-[12px] font-bold text-[#0e2053]">{title}</p>
        <p className="text-[12px] leading-relaxed text-[#0e2053]">{children}</p>
      </div>
    </aside>
  );
}
