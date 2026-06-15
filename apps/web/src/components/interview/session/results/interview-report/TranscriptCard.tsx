"use client";

import { useMemo, useState } from "react";
import { Filter } from "lucide-react";

import { cn } from "@/lib/utils";

export type TranscriptTurn = {
  id: string;
  role: "user" | "ai" | "system";
  text: string;
  createdAt: Date | string;
};

type RoleFilter = "all" | "user" | "ai";

export function TranscriptCard({ turns }: { turns: TranscriptTurn[] }) {
  const [role, setRole] = useState<RoleFilter>("all");

  const filtered = useMemo(
    () =>
      role === "all"
        ? turns
        : turns.filter((t) => (role === "user" ? t.role === "user" : t.role === "ai")),
    [role, turns],
  );

  const userCount = turns.filter((t) => t.role === "user").length;
  const aiCount = turns.filter((t) => t.role === "ai").length;

  return (
    <section className="rounded-lg border border-[#E8EAEC] bg-white">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E8EAEC] px-6 py-4">
        <div>
          <h2 className="text-[20px] font-semibold leading-tight tracking-tight text-[#2D3B45]">
            Full transcript
          </h2>
          <p className="mt-1 text-[14px] leading-snug text-[#6B7280]">
            <span className="font-semibold text-[#2D3B45]">{turns.length}</span>{" "}
            turn{turns.length === 1 ? "" : "s"} captured ·{" "}
            <span className="font-semibold text-[#0770A3]">{userCount}</span>{" "}
            you ·{" "}
            <span className="font-semibold text-[#7A5A18]">{aiCount}</span>{" "}
            interviewer.
          </p>
        </div>
        <div className="inline-flex items-center gap-1 rounded-md border border-[#E8EAEC] bg-white p-1">
          <Filter className="ml-1 size-3.5 text-[#9AA3AD]" aria-hidden />
          {(
            [
              { id: "all", label: "All" },
              { id: "user", label: "You" },
              { id: "ai", label: "AI" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setRole(opt.id)}
              className={cn(
                "rounded px-2.5 py-1 text-[12px] font-semibold transition-colors",
                role === opt.id
                  ? "bg-[#EDEEF0] text-[#2D3B45]"
                  : "text-[#6B7280] hover:bg-[#F8F9FA]",
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </header>

      {filtered.length === 0 ? (
        <div className="px-6 py-8 text-center text-[14px] text-[#6B7280]">
          No turns captured. Transcript fills in as the call streams.
        </div>
      ) : (
        <ul className="divide-y divide-[#E8EAEC]">
          {filtered.map((turn) => {
            const isUser = turn.role === "user";
            return (
              <li key={turn.id} className="px-6 py-3.5">
                <div className="flex items-center justify-between gap-3">
                  <span
                    className={cn(
                      "inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.06em]",
                      isUser ? "text-[#0770A3]" : "text-[#7A5A18]",
                    )}
                  >
                    <span
                      className={cn(
                        "inline-block size-1.5 rounded-full",
                        isUser ? "bg-[#0770A3]" : "bg-[#7A5A18]",
                      )}
                      aria-hidden
                    />
                    {isUser ? "You" : "Interviewer"}
                  </span>
                  <span className="text-[11px] text-[#9AA3AD]">
                    {new Date(turn.createdAt).toLocaleTimeString()}
                  </span>
                </div>
                <p className="mt-1 text-[13px] leading-relaxed text-[#2D3B45]">
                  {turn.text}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
