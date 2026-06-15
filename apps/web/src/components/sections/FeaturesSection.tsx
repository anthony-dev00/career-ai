"use client";

import { motion } from "motion/react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { ArrowRight, Sparkles, Wand2 } from "lucide-react";

type FeatureConfig = {
  title: string;
  description: string;
  href: string;
  palette: "navy" | "gold" | "blue" | "slate";
  chips: string[];
  preview: {
    headline: string;
    rows: string[];
  };
};

const features: FeatureConfig[] = [
  {
    title: "AI Interview Rooms",
    description:
      "Adaptive mock interviews with voice, pacing controls, and coaching nudges that feel like a calm proctor beside you.",
    href: "/features/ai-interview",
    palette: "navy",
    chips: ["Adaptive follow-ups", "Live scoring", "Supportive tone"],
    preview: {
      headline: "Live Q&A",
      rows: ["Warm welcome", "Role-specific prompts", "Instant feedback"],
    },
  },
  {
    title: "Resume Analysis",
    description:
      "ATS-aware resume feedback that fixes clarity, structure, and keywords while keeping your voice intact.",
    href: "/features/cv-analysis",
    palette: "gold",
    chips: ["ATS checks", "Recruiter-ready", "Plain language notes"],
    preview: {
      headline: "Clarity scan",
      rows: ["Impact bullets", "Skill highlights", "Formatting tips"],
    },
  },
  {
    title: "Speech Coach",
    description:
      "Live speech guidance that reduces filler words, smooths pace, and keeps you grounded with friendly reminders.",
    href: "/features/speech-analysis",
    palette: "blue",
    chips: ["Filler reduction", "Breath cues", "Confidence meter"],
    preview: {
      headline: "Delivery check",
      rows: ["Steady pace", "Warm tone", "Clear phrasing"],
    },
  },
  {
    title: "Work Simulations",
    description:
      "Guided role-play for scenarios like client calls, presentations, and escalations so you can practice before it counts.",
    href: "/features/work-simulations",
    palette: "slate",
    chips: ["Guided practice", "Scenario notes", "Replay and reflect"],
    preview: {
      headline: "Scenario brief",
      rows: ["Context cues", "Tasks list", "Next action"],
    },
  },
];

export function FeaturesSection() {
  return (
    <section
      id="features"
      className="relative mx-auto max-w-6xl px-4 py-8 md:py-16 white-hero-bg"
    >
      <div className="mx-auto mb-12 max-w-3xl text-center">
        <motion.h2
          initial={{ opacity: 0, y: 8 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.4 }}
          className="text-2xl font-semibold tracking-tight sm:text-3xl md:text-4xl text-gray-900"
        >
          Four pillars of calm, premium training
        </motion.h2>
        <motion.p
          initial={{ opacity: 0, y: 8 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="mt-4 text-lg text-readable"
        >
          A clean, Apple-like interface with white, black, navy, and gold
          accents. Add your UI screenshots to these frames and keep the motion
          subtle, intentional, and reassuring.
        </motion.p>
      </div>

      <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
        {features.map((f, i) => (
          <motion.div
            key={f.title}
            initial={{ opacity: 0, y: 12 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.4, delay: i * 0.05 }}
          >
            <Card className="relative overflow-hidden border-gray-200 bg-white/90 elegant-shadow hover:elegant-shadow-xl transition-all duration-300 rounded-2xl h-full group">
              <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-slate-900 via-amber-400 to-blue-700 opacity-70" />
              <CardContent className="p-4 space-y-5 sm:p-6">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="inline-flex items-center gap-2 rounded-full bg-slate-900 text-white px-3 py-1 text-xs font-semibold">
                      <Sparkles className="h-3 w-3 text-amber-300" />
                      Flagship
                    </div>
                    <h3 className="mt-3 text-xl font-bold text-gray-900 sm:text-2xl">
                      {f.title}
                    </h3>
                    <p className="text-readable leading-relaxed mt-2">
                      {f.description}
                    </p>
                  </div>
                  <Link href={f.href} className="shrink-0">
                    <Button
                      variant="outline"
                      className="rounded-full border-slate-200 text-slate-900 hover:white-on-blue hover:text-white w-full sm:w-auto"
                    >
                      Learn more
                      <ArrowRight className="h-4 w-4 ml-2" />
                    </Button>
                  </Link>
                </div>

                <div className="flex flex-wrap gap-2">
                  {f.chips.map((chip) => (
                    <span
                      key={chip}
                      className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-800"
                    >
                      {chip}
                    </span>
                  ))}
                </div>

                <PreviewMock palette={f.palette} headline={f.preview.headline} rows={f.preview.rows} />
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

function PreviewMock({
  palette,
  headline,
  rows,
}: {
  palette: "navy" | "gold" | "blue" | "slate";
  headline: string;
  rows: string[];
}) {
  const paletteMap: Record<"navy" | "gold" | "blue" | "slate", string> = {
    navy: "from-slate-900 via-slate-800 to-blue-900 text-white",
    gold: "from-amber-200 via-amber-100 to-white text-slate-900",
    blue: "from-blue-100 via-white to-slate-50 text-slate-900",
    slate: "from-slate-100 via-white to-slate-50 text-slate-900",
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4">
      <div
        className={`rounded-xl bg-gradient-to-br ${paletteMap[palette]} p-4 shadow-inner`}
      >
        <div className="flex items-center justify-between text-sm font-semibold">
          <span>{headline}</span>
          <span className="rounded-full bg-black/10 px-3 py-1 text-[11px]">
            UI screenshot soon
          </span>
        </div>
        <div className="mt-3 space-y-2 text-xs">
          {rows.map((row) => (
            <div
              key={row}
              className="flex items-center justify-between rounded-lg bg-black/10 px-3 py-2"
            >
              <span>{row}</span>
              <Wand2 className="h-4 w-4 opacity-70" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
