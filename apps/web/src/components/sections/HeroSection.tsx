"use client";

import { motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { FlipWords } from "@/components/ui/flip-words";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Play,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";

export function HeroSection() {
  const words = ["interviews", "pitches", "presentations", "negotiations"];
  const previewTiles = [
    {
      title: "AI Interview Room",
      subtitle: "Adaptive follow-ups • Calm pacing",
      accent: "bg-gradient-to-br from-slate-900 via-slate-800 to-blue-900",
    },
    {
      title: "Resume Clarity View",
      subtitle: "ATS check • Recruiter-ready language",
      accent: "bg-gradient-to-br from-amber-200 via-amber-100 to-white",
      text: "text-slate-900",
    },
  ];

  return (
    <section className="relative overflow-hidden white-hero-bg min-h-screen">
      <div className="absolute inset-0 pointer-events-none">
        <div className="absolute -top-20 left-10 h-72 w-72 rounded-full bg-amber-200/30 blur-3xl" />
        <div className="absolute -bottom-24 right-0 h-80 w-80 rounded-full bg-blue-200/25 blur-3xl" />
      </div>
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-16 sm:gap-10 sm:py-20 md:gap-12 md:py-28 relative z-10 lg:flex-row lg:items-center">
        <motion.span
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="inline-flex items-center gap-2 rounded-full white-on-blue-gradient px-6 py-3 text-sm font-medium shadow-lg"
        >
          <Sparkles className="w-4 h-4" />
          Complete Career Training · From Prep to Success
        </motion.span>

        <div className="flex-1 space-y-8 text-center lg:text-left">
          <motion.h1
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="text-balance text-3xl font-bold tracking-tight sm:text-4xl md:text-5xl lg:text-6xl text-gray-900"
          >
            Master Your{" "}
            <div className="inline-block">
              <FlipWords words={words} className="gold-text" />
            </div>{" "}
            with <span className="gold-text">MyThorneAI</span>
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.3 }}
            className="max-w-2xl text-pretty text-lg text-readable md:text-xl"
          >
            A calm, high-performance coach for interviews, resumes, and speech.
            Expect clear guidance, adaptive follow-ups, and a polished look that
            feels like a modern Apple-style workspace.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.4 }}
            className="flex flex-col items-center gap-4 sm:flex-row lg:items-start"
          >
            <Link href="/auth/signup">
              <Button className="white-on-blue-gradient hover:blue-bg-light px-8 py-4 text-lg font-semibold rounded-xl shadow-lg transition-all duration-200 flex items-center gap-2">
                Start Free Training
                <ArrowRight className="w-5 h-5" />
              </Button>
            </Link>
            <Link href="/features">
              <Button
                variant="outline"
                className="blue-on-white hover:white-on-blue hover:text-white px-8 py-4 text-lg font-semibold rounded-xl shadow-lg transition-all duration-200 flex items-center gap-2"
              >
                <Zap className="w-5 h-5" />
                Explore features
              </Button>
            </Link>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.6 }}
            className="grid grid-cols-2 gap-3 text-sm text-readable sm:gap-4 md:grid-cols-4"
          >
            {[
              { title: "Resume Analysis", desc: "ATS-ready resumes" },
              { title: "AI Interview", desc: "Adaptive follow-ups" },
              { title: "Speech Coach", desc: "Fewer fillers, steady pace" },
              { title: "Work Sims", desc: "Role-specific practice" },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-xl border border-slate-200 bg-white/80 px-4 py-3 shadow-sm"
              >
                <div className="text-sm font-semibold text-gray-900">
                  {item.title}
                </div>
                <div className="text-xs text-muted-foreground">{item.desc}</div>
              </div>
            ))}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 }}
            className="flex flex-wrap items-center justify-center gap-3 text-xs text-muted-foreground lg:justify-start"
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2">
              <ShieldCheck className="h-4 w-4 text-primary" />
              Private and secure practice
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2">
              <CheckCircle2 className="h-4 w-4 text-amber-500" />
              Neurodiversity-friendly pacing
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-2">
              <Play className="h-4 w-4 text-blue-600" />
              Ready for your UI screenshots
            </div>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="relative w-full max-w-xl mx-auto lg:mx-0"
        >
          <div className="absolute inset-0 -z-10 rounded-[32px] bg-gradient-to-br from-slate-900 via-slate-800 to-black blur-3xl opacity-60" />
          <div className="rounded-[28px] border border-slate-800 bg-slate-900/90 p-6 shadow-2xl ring-1 ring-slate-700/70">
            <div className="flex items-center justify-between text-xs text-slate-200">
              <span className="inline-flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Live preview
              </span>
              <span className="rounded-full bg-white/10 px-3 py-1 text-[11px] text-amber-200">
                Add your product shots
              </span>
            </div>
            <div className="mt-4 grid gap-4 md:grid-cols-2">
              {previewTiles.map((tile, idx) => (
                <motion.div
                  key={tile.title}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.4 + idx * 0.05 }}
                  className={`rounded-2xl ${tile.accent} p-4 shadow-lg border border-white/10 text-white`}
                >
                  <div className="text-sm font-semibold">{tile.title}</div>
                  <div
                    className={`mt-1 text-xs opacity-80 ${tile.text ?? "text-white/80"}`}
                  >
                    {tile.subtitle}
                  </div>
                  <div className="mt-3 space-y-2">
                    <div className="rounded-xl bg-black/20 px-3 py-2 text-[11px] flex items-center justify-between">
                      <span>Placeholder UI</span>
                      <span className="rounded-full bg-white/20 px-2 py-0.5 text-[10px]">
                        Screenshot soon
                      </span>
                    </div>
                    <div className="rounded-xl bg-black/10 px-3 py-2 text-[11px] flex items-center justify-between">
                      <span>Timing & cues</span>
                      <span className="text-amber-200">Smooth animations</span>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
