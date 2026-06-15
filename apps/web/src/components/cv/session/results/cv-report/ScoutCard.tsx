"use client";

/**
 * ScoutCard — Phase 5 collectible scorecard.
 *
 * Trading-card visual treatment of the overall scout verdict. Lives between
 * the Scorecard zone and the Try-this-next callout. Built to be the page's
 * "show this to a friend" moment.
 *
 * Front face:
 *   ┌──────────────────────────────────────────────┐
 *   │  ENVIRONMENTAL SCI · SCOUT CARD              │
 *   │  ┌────────┐  STUDENT NAME / FILE             │
 *   │  │  🌟   │  ────────────────────             │
 *   │  │ 88    │  Writing quality    ▓▓▓▓▓▓▓▓ 100 │
 *   │  │/100  │  Match to role      ▓▓░░░░░░  20 │
 *   │  └────────┘  Numbers          ▓▓▓▓▓▓▓▓ 100 │
 *   │              Variety           ▓▓▓▓▓░░░  62 │
 *   │  ─────────────────────────────────────────  │
 *   │  STRENGTH  →  Contact 75 (mostly clean)     │
 *   │  WEAKNESS  →  Summary 0 (needs attention)   │
 *   └──────────────────────────────────────────────┘
 *
 * Hover: 3D tilt via framer-motion useMotionValue + useTransform on mouse
 * position. Honors reduced-motion (static).
 *
 * Metallic frame: animated linear-gradient background-position shimmer on
 * the border. CSS only, no canvas, no extra deps.
 */

import { useRef } from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";

import type { CVAnalysisBundle } from "@/types/cv";

import { useCountUp } from "./atoms";
import { categoryFromScore, toneHex } from "./helpers";
import type { SectionKey } from "./types";

type SectionSummary = { key: SectionKey; label: string; score: number | null };

export function ScoutCard({
  score,
  emoji,
  fileName,
  targetRole,
  overall,
  sectionSummaries,
}: {
  score: number | null;
  emoji: string;
  fileName: string;
  targetRole?: string | null;
  overall: CVAnalysisBundle["overall"] | null | undefined;
  sectionSummaries: SectionSummary[];
}) {
  // Don't render if there's no overall — card without a score is sad.
  if (score === null) return null;

  const writing = overall?.bullet_quality_score ?? null;
  const match = overall?.role_alignment_score ?? null;
  const numbers =
    overall?.impact_density === null || overall?.impact_density === undefined
      ? null
      : Math.round(overall.impact_density * 100);
  const verbs =
    overall?.action_verb_diversity === null ||
    overall?.action_verb_diversity === undefined
      ? null
      : Math.round(overall.action_verb_diversity * 100);

  const present = sectionSummaries.filter((s) => s.score !== null);
  const strongest = present
    .slice()
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
  const weakest = present
    .slice()
    .sort((a, b) => (a.score ?? 0) - (b.score ?? 0))[0];

  return (
    <TiltWrap>
      <article
        className="relative overflow-hidden rounded-2xl p-[2px]"
        style={{
          // Metallic frame: animated linear gradient via inline background.
          backgroundImage:
            "linear-gradient(120deg, #B0BEC5, #ECEFF1 22%, #80868B 38%, #ECEFF1 52%, #B0BEC5 68%, #ECEFF1 82%, #80868B 100%)",
          backgroundSize: "300% 300%",
          animation: "scoutCardShimmer 6s linear infinite",
        }}
      >
        <style jsx global>{`
          @keyframes scoutCardShimmer {
            0% {
              background-position: 0% 50%;
            }
            100% {
              background-position: 100% 50%;
            }
          }
        `}</style>
        <div className="relative overflow-hidden rounded-[14px] bg-[#0E141B] text-white">
          {/* Subtle radial glow behind score */}
          <div
            className="pointer-events-none absolute -left-12 top-0 size-72"
            style={{
              background:
                "radial-gradient(circle, rgba(0,86,210,0.32) 0%, rgba(0,0,0,0) 65%)",
            }}
            aria-hidden
          />

          {/* Top bar */}
          <header className="relative flex items-center justify-between gap-4 border-b border-white/10 px-6 py-3">
            <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.18em] text-white/70">
              <span
                className="inline-block size-2 rounded-full bg-gradient-to-br from-[#FFD15C] to-[#CF4A00]"
                aria-hidden
              />
              Scout card
            </div>
            <div className="truncate text-[12px] font-medium text-white/60">
              {targetRole ? `Target · ${targetRole}` : "CV Analysis"}
            </div>
          </header>

          {/* Body */}
          <div className="relative grid gap-6 px-6 py-6 sm:grid-cols-[auto_1fr] sm:items-center">
            {/* Portrait — emoji + big score */}
            <Portrait score={score} emoji={emoji} />

            {/* Attributes */}
            <div className="space-y-4">
              <div>
                <div className="truncate text-[18px] font-semibold tracking-tight text-white">
                  {fileName}
                </div>
                <div className="text-[11px] uppercase tracking-[0.18em] text-white/50">
                  Attribute breakdown
                </div>
              </div>
              <div className="space-y-2.5">
                <AttrBar label="Writing quality" value={writing} />
                <AttrBar label="Match to role" value={match} />
                <AttrBar label="Numbers in bullets" value={numbers} />
                <AttrBar label="Variety of verbs" value={verbs} />
              </div>
            </div>
          </div>

          {/* Strength / Weakness footer */}
          <footer className="relative grid gap-2 border-t border-white/10 px-6 py-4 sm:grid-cols-2">
            <FooterRow
              label="Strength"
              section={strongest}
              tone="strong"
            />
            <FooterRow
              label="Weakness"
              section={weakest}
              tone="focus"
            />
          </footer>
        </div>
      </article>
    </TiltWrap>
  );
}

function Portrait({
  score,
  emoji,
}: {
  score: number;
  emoji: string;
}) {
  const cat = categoryFromScore(score);
  const tone = toneHex(cat);
  const animated = useCountUp(score, 1200) ?? 0;
  return (
    <div
      className="relative flex size-32 shrink-0 flex-col items-center justify-center rounded-xl border border-white/10 bg-white/5"
      style={{
        boxShadow: `inset 0 0 0 1px ${tone}33, 0 0 32px ${tone}22`,
      }}
    >
      <span className="text-[36px] leading-none" aria-hidden>
        {emoji || "🛡"}
      </span>
      <span
        className="mt-1 text-[36px] font-semibold leading-none tabular-nums"
        style={{ color: tone }}
      >
        {animated}
      </span>
      <span className="mt-0.5 text-[10px] font-bold uppercase tracking-[0.18em] text-white/50">
        / 100
      </span>
    </div>
  );
}

function AttrBar({
  label,
  value,
}: {
  label: string;
  value: number | null;
}) {
  const cat = categoryFromScore(value);
  const tone = toneHex(cat);
  const pct = value === null ? 0 : Math.max(0, Math.min(100, value));
  const animated = useCountUp(value, 1100);
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-3">
        <span className="text-[12px] font-semibold uppercase tracking-[0.06em] text-white/70">
          {label}
        </span>
        <span
          className="text-[14px] font-semibold tabular-nums"
          style={{ color: value === null ? "rgba(255,255,255,0.4)" : tone }}
        >
          {animated === null ? "—" : animated}
        </span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 1.1, ease: "easeOut" }}
          className="h-full rounded-full"
          style={{ backgroundColor: tone }}
        />
      </div>
    </div>
  );
}

function FooterRow({
  label,
  section,
  tone,
}: {
  label: string;
  section: SectionSummary | undefined;
  tone: "strong" | "focus";
}) {
  if (!section) return null;
  const cat = categoryFromScore(section.score);
  const color = toneHex(tone === "strong" ? "strong" : "focus");
  const summary =
    section.score === null
      ? ""
      : section.score >= 70
        ? "mostly clean"
        : section.score >= 45
          ? "some work needed"
          : "needs attention";
  return (
    <div className="flex items-center gap-3">
      <span
        className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.18em]"
        style={{ color }}
      >
        <span
          className="inline-block size-1.5 rounded-full"
          style={{ backgroundColor: color }}
          aria-hidden
        />
        {label}
      </span>
      <span className="text-[14px] font-semibold text-white">
        {section.label}
      </span>
      <span
        className="text-[13px] font-semibold tabular-nums"
        style={{
          color: section.score === null ? "rgba(255,255,255,0.4)" : toneHex(cat),
        }}
      >
        {section.score === null ? "—" : section.score}
      </span>
      {summary ? (
        <span className="truncate text-[12px] text-white/50">({summary})</span>
      ) : null}
    </div>
  );
}

/**
 * 3D tilt wrapper. Reads pointer position on mouse-move, maps to small X/Y
 * rotation via framer-motion springs. Honors reduced-motion: returns
 * children inert.
 */
function TiltWrap({ children }: { children: React.ReactNode }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement | null>(null);
  const mx = useMotionValue(0);
  const my = useMotionValue(0);
  const rx = useSpring(useTransform(my, [-0.5, 0.5], [6, -6]), {
    stiffness: 200,
    damping: 18,
  });
  const ry = useSpring(useTransform(mx, [-0.5, 0.5], [-6, 6]), {
    stiffness: 200,
    damping: 18,
  });

  if (reduce) {
    return <div ref={ref}>{children}</div>;
  }

  return (
    <motion.div
      ref={ref}
      style={{
        rotateX: rx,
        rotateY: ry,
        transformStyle: "preserve-3d",
        perspective: 1200,
      }}
      onMouseMove={(e) => {
        const el = ref.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width - 0.5;
        const py = (e.clientY - r.top) / r.height - 0.5;
        mx.set(px);
        my.set(py);
      }}
      onMouseLeave={() => {
        mx.set(0);
        my.set(0);
      }}
    >
      {children}
    </motion.div>
  );
}
