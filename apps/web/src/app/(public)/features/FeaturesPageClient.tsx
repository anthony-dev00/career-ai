"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { motion } from "motion/react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import {
  Sparkles,
  ArrowRight,
  Mic,
  FileText,
  ClipboardList,
  Headphones,
  Check,
  X,
  Minus,
} from "lucide-react";

/* ─── Data ──────────────────────────────────────────── */

type FeatureCard = {
  title: string;
  description: string;
  href: string;
  tone: "blue-overlay" | "gold" | "gray" | "blue" | "gold-variant";
  imageSrc: string;
  comingSoon?: boolean;
};

const featureCards: FeatureCard[] = [
  {
    title: "AI Interview",
    description:
      "Practice real interview questions with calm pacing, voice guidance, and instant feedback.",
    href: "/features/ai-interview",
    tone: "blue-overlay",
    imageSrc: "/images/modules/ai-interview.png",
  },
  {
    title: "Resume Analysis/Builder",
    description:
      "Build and improve your resume with AI guidance tailored to your career goals.",
    href: "/features/cv-analysis",
    tone: "gold",
    imageSrc: "/images/modules/cv-analysis.png",
  },
  {
    title: "Work Simulation",
    description:
      "Practice real workplace scenarios step by step in a safe, guided environment.",
    href: "/features/work-simulations",
    tone: "gray",
    imageSrc: "/images/modules/work-simulation.png",
  },
  {
    title: "Speech Coach",
    description:
      "Improve clarity, confidence, and pacing with supportive AI speech feedback.",
    href: "/features/speech-analysis",
    tone: "blue",
    imageSrc: "/images/modules/speech-coach.png",
  },
  {
    title: "Post Secondary Counseling AI",
    description:
      "AI support for post-secondary planning, decisions, and student transitions.",
    href: "/contact",
    tone: "gray",
    imageSrc: "/images/modules/post-sec-counseling.png",
    comingSoon: true,
  },
];

const comparisonRows: {
  feature: string;
  myThorne: boolean;
  others: boolean | "partial";
}[] = [
  { feature: "AI Interview Practice", myThorne: true, others: "partial" },
  { feature: "Resume Analysis & AI Builder", myThorne: true, others: "partial" },
  { feature: "Work Simulation Scenarios", myThorne: true, others: false },
  {
    feature: "Speech Coach with Clarity Analysis",
    myThorne: true,
    others: false,
  },
  {
    feature: "Post-Secondary Counseling AI",
    myThorne: true,
    others: false,
  },
];

const dashboardTasks = [
  {
    icon: Headphones,
    iconBg: "bg-orange-500/20",
    iconColor: "text-orange-400",
    title: "AI Interview",
    subtitle: "Today's question ready — answer it",
    status: "Active",
    statusBg: "bg-orange-500/20",
    statusColor: "text-orange-400",
  },
  {
    icon: FileText,
    iconBg: "bg-white/10",
    iconColor: "text-white/70",
    title: "Resume Builder",
    subtitle: "2 AI suggestions to review",
    status: "Done",
    statusBg: "bg-green-500/15",
    statusColor: "text-green-400",
  },
  {
    icon: Mic,
    iconBg: "bg-orange-500/20",
    iconColor: "text-orange-400",
    title: "Speech Coach",
    subtitle: "Pacing improved 12% this week",
    status: "In Progress",
    statusBg: "bg-orange-500/20",
    statusColor: "text-orange-400",
  },
  {
    icon: ClipboardList,
    iconBg: "bg-white/10",
    iconColor: "text-white/70",
    title: "Work Simulation",
    subtitle: "Scenario 3 of 5 — keep going",
    status: "In Progress",
    statusBg: "bg-orange-500/20",
    statusColor: "text-orange-400",
  },
];

/* ─── Reusable Badge Pill ───────────────────────────── */

function BadgePill({ children }: { children: React.ReactNode }) {
  return (
    <div className="inline-flex items-center gap-2 rounded-3xl border border-[var(--marketing-border)] bg-[var(--marketing-blue-50)] px-[17px] py-[9px]">
      <Sparkles className="h-4 w-4" />
      <span className="bg-gradient-to-t from-[var(--marketing-blue-900)] to-[var(--marketing-blue-700)] bg-clip-text text-sm font-normal text-transparent">
        {children}
      </span>
    </div>
  );
}

/* ─── Section 1: Hero ───────────────────────────────── */

function HeroSection() {
  return (
   <section className="relative -mt-[96px] overflow-hidden bg-[#0F172A] pt-[96px]">
      {/* Radial gradient overlay */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            "radial-gradient(ellipse at top, rgba(26,58,158,0.5) 0%, transparent 70%)",
        }}
      />

      <div className="relative mx-auto flex max-w-5xl flex-col items-center gap-10 px-6 pb-12 pt-[120px] text-center md:px-[100px]">
        <motion.div
          initial={{ opacity: 0.5 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
        >
          <BadgePill>Features Overview</BadgePill>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="text-4xl font-bold leading-tight tracking-tight text-white sm:text-5xl lg:text-[56px] lg:leading-[68px]"
        >
          Everything You Need to
          <br />
          Succeed in Your Career.
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="max-w-[628px] text-lg leading-relaxed text-gray-300"
        >
          From AI interview coaching to real-time feedback — MyThorneAI bundles
          every tool a modern learner needs into one seamless platform.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.15 }}
          className="flex flex-wrap items-center justify-center gap-4"
        >
          <Button
            asChild
            className="rounded-lg bg-gradient-to-t from-[var(--marketing-blue-900)] to-[var(--marketing-blue-700)] px-6 py-2.5 text-white hover:opacity-90"
          >
            <Link href="/book-demo">
              Start Practicing
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
          <Button
            asChild
            variant="outline"
            className="rounded-lg border-white/30 bg-transparent px-6 py-2.5 text-white shadow-none hover:bg-white/10 hover:text-white dark:bg-transparent dark:hover:bg-white/10"
          >
            <Link href="#features-cards">
              See Features
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </motion.div>
      </div>
    </section>
  );
}

/* ─── Section 2: Feature Cards (accordion) ──────────── */

const expandedOverlay: Record<FeatureCard["tone"], string> = {
  "blue-overlay": "bg-[rgba(116,138,238,0.9)]",
  gold: "bg-[rgba(212,161,29,0.85)]",
  gray: "bg-[rgba(100,116,139,0.85)]",
  blue: "bg-[rgba(116,138,238,0.9)]",
  "gold-variant": "bg-[rgba(212,161,29,0.85)]",
};

function FeatureCardsSection() {
  const [activeIdx, setActiveIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleContainerMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    if (!container) return;
    const cards = container.children;
    const containerRect = container.getBoundingClientRect();
    const mouseX = e.clientX - containerRect.left;

    let accWidth = 0;
    for (let i = 0; i < cards.length; i++) {
      const cardRect = cards[i].getBoundingClientRect();
      accWidth += cardRect.width;
      if (i < cards.length - 1) accWidth += 10;
      if (mouseX <= accWidth) {
        if (activeIdx !== i) setActiveIdx(i);
        return;
      }
    }
  };

  return (
    <section
      id="features-cards"
      className="bg-[var(--marketing-cream)] px-6 py-10 sm:px-8 lg:px-12 lg:py-16"
    >
      {/* Header */}
      <div className="mx-auto flex max-w-[1440px] flex-col items-center gap-10 px-6 py-10 md:px-[100px]">
        <BadgePill>Features</BadgePill>

        <motion.h2
          initial={{ opacity: 0, y: 8 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.4, delay: 0.05 }}
          className="text-center text-[40px] font-bold leading-[1.12] tracking-[-1.12px] text-[var(--marketing-text)] md:text-[56px]"
        >
          Practice That Builds{" "}
          <span className="text-[var(--marketing-gold)]">Real Confidence</span>
        </motion.h2>

        <p className="max-w-[628px] text-center text-[18px] leading-[26px] text-[var(--marketing-text-muted)]">
          Structured AI tools designed for interviews, communication, and
          workplace readiness
        </p>
      </div>

      {/* Accordion cards — mouse tracking on container */}
      <div
        ref={containerRef}
        onMouseMove={handleContainerMouseMove}
        onMouseLeave={() => setActiveIdx(0)}
        className="mx-auto flex max-w-[1440px] items-start justify-center gap-[10px] px-6 py-10 md:px-[50px]"
      >
        {featureCards.map((card, i) => {
          const isExpanded = activeIdx === i;

          return (
            <div
              key={card.title}
              className="relative hidden h-[445px] shrink-0 flex-col justify-end overflow-hidden rounded-[20px] border border-[var(--marketing-blue-50)] transition-[flex] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] md:flex"
              style={{ flex: isExpanded ? "4 1 417px" : "0.5 1 100px" }}
            >
              {/* Background image */}
              <Image
                src={card.imageSrc}
                alt={card.title}
                fill
                sizes="(max-width: 768px) 0px, 417px"
                className="absolute inset-0 object-cover"
              />

              {/* Overlay */}
              <div
                className={`absolute inset-0 rounded-[20px] transition-colors duration-500 ${
                  isExpanded ? expandedOverlay[card.tone] : "bg-black/60"
                }`}
              />

              {/* Clickable link overlay */}
              <Link
                href={card.href}
                className="absolute inset-0 z-20"
                aria-label={card.title}
              />

              {/* Content */}
              <div className="relative z-10 flex flex-col gap-2.5 p-6">
                <div className="flex items-center justify-between">
                  <h3
                    className={`whitespace-nowrap font-medium tracking-[-0.48px] text-white transition-all duration-500 ${
                      isExpanded
                        ? "text-[24px] leading-[32px]"
                        : "text-[14px] leading-[20px]"
                    }`}
                    style={{
                      writingMode: isExpanded
                        ? "horizontal-tb"
                        : "vertical-rl",
                      textOrientation: "mixed",
                    }}
                  >
                    {card.title}
                  </h3>
                  {card.comingSoon && (
                    <span
                      className={`shrink-0 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white transition-opacity duration-300 ${
                        isExpanded ? "opacity-100" : "opacity-0"
                      }`}
                    >
                      Soon
                    </span>
                  )}
                </div>
                <p
                  className={`text-[14px] font-normal leading-[20px] text-white transition-all duration-500 ${
                    isExpanded
                      ? "max-h-[60px] opacity-100"
                      : "max-h-0 overflow-hidden opacity-0"
                  }`}
                >
                  {card.description}
                </p>
                {/* Arrow button */}
                <div
                  className={`mt-2 flex justify-end transition-opacity duration-300 ${
                    isExpanded ? "opacity-100" : "opacity-0"
                  }`}
                >
                  <div className="flex h-[42px] w-[70px] items-center justify-center rounded-[10px] bg-white/20">
                    <ArrowRight className="-rotate-34 h-5 w-5 text-white" />
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {/* Mobile: stacked cards */}
        <div className="flex w-full flex-col gap-4 md:hidden">
          {featureCards.map((card) => (
            <Link
              key={card.title}
              href={card.href}
              className="group relative block h-[200px] overflow-hidden rounded-[20px] border border-[var(--marketing-blue-50)]"
            >
              <Image
                src={card.imageSrc}
                alt={card.title}
                fill
                sizes="(min-width: 768px) 0px, 100vw"
                className="absolute inset-0 object-cover"
              />
              <div
                className={`absolute inset-0 ${expandedOverlay[card.tone]}`}
              />
              <div className="relative z-10 flex h-full flex-col justify-end p-6">
                <h3 className="text-xl font-medium tracking-[-0.48px] text-white">
                  {card.title}
                </h3>
                <p className="mt-1 text-sm text-white/80">
                  {card.description}
                </p>
                {card.comingSoon && (
                  <span className="mt-2 w-fit rounded-full bg-white/20 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-white">
                    Coming Soon
                  </span>
                )}
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── Dashboard Mockup (part of Section 3) ──────────── */

function DashboardMockup() {
  return (
    <div className="relative overflow-hidden rounded-[20px] bg-[#0d1b4b] p-6 shadow-[0px_30px_80px_0px_rgba(13,27,75,0.2)]">
      {/* Decorative orange glow */}
      <div className="absolute -top-12 right-8 h-44 w-44 rounded-full bg-orange-400/10" />

      {/* macOS window chrome */}
      <div className="mb-5 flex gap-2">
        <div className="h-2.5 w-2.5 rounded-[5px] bg-[#ff5f57]" />
        <div className="h-2.5 w-2.5 rounded-[5px] bg-[#febc2e]" />
        <div className="h-2.5 w-2.5 rounded-[5px] bg-[#28c840]" />
      </div>

      <p className="mb-4 text-xs tracking-wider text-gray-400">
        YOUR DAILY READINESS
      </p>

      <div className="space-y-3">
        {dashboardTasks.map((task) => (
          <div
            key={task.title}
            className="flex items-center gap-3 rounded-[10px] bg-white/[0.06] px-4 py-3"
          >
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${task.iconBg}`}
            >
              <task.icon className={`h-5 w-5 ${task.iconColor}`} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-white">{task.title}</p>
              <p className="text-xs text-gray-400">{task.subtitle}</p>
            </div>
            <span
              className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${task.statusBg} ${task.statusColor}`}
            >
              {task.status}
            </span>
          </div>
        ))}
      </div>

      {/* Readiness bar */}
      <div className="mt-5 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-gray-400">Overall Readiness</span>
          <span className="font-bold text-[#e8a020]">B2 — Good</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
            <div
              className="h-full rounded-full bg-[#e8a020]"
              style={{ width: "72%" }}
            />
          </div>
          <span className="text-[11px] font-bold text-[#e8a020]">72%</span>
        </div>
      </div>
    </div>
  );
}

/* ─── Section 3: Build for Learners ─────────────────── */

function BuildForLearnersSection() {
  return (
    <section className="bg-[var(--marketing-cream)] px-6 py-16 sm:px-8 lg:px-12 lg:py-20">
      <div className="mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-2">
        {/* Dashboard mockup — appears first on mobile, left on desktop */}
        <motion.div
          initial={{ opacity: 0, x: -24 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.5 }}
        >
          <DashboardMockup />
        </motion.div>

        {/* Text content */}
        <motion.div
          initial={{ opacity: 0, x: 24 }}
          whileInView={{ opacity: 1, x: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="flex flex-col gap-8"
        >
          <BadgePill>Build for Learners</BadgePill>

          <h2 className="text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl lg:text-[44px] lg:leading-[52px]">
            The Readiness Platform
            <br />
            <span className="text-[var(--marketing-gold)]">Built Around You</span>
          </h2>

          <p className="max-w-lg text-lg leading-relaxed text-gray-600">
            Every tool in MyThorneAI connects to give you a single, clear picture
            of where you stand — and exactly what to do next.
          </p>
        </motion.div>
      </div>
    </section>
  );
}

/* ─── Section 4: Why MyThorneAI ──────────────────────── */

function StatusIcon({ value }: { value: boolean | "partial" }) {
  if (value === true)
    return (
      <>
        <span className="sr-only">available</span>
        <Check aria-hidden="true" className="mx-auto h-5 w-5 text-green-500" />
      </>
    );
  if (value === "partial")
    return (
      <>
        <span className="sr-only">partial</span>
        <Minus
          aria-hidden="true"
          className="mx-auto h-5 w-5 text-[var(--marketing-gold)]"
        />
      </>
    );
  return (
    <>
      <span className="sr-only">unavailable</span>
      <X aria-hidden="true" className="mx-auto h-5 w-5 text-gray-400" />
    </>
  );
}

function WhyMyThorneAISection() {
  return (
    <section className="bg-[var(--marketing-navy)] px-6 py-16 sm:px-8 lg:px-12 lg:py-24">
      <div className="mx-auto max-w-6xl">
        {/* Header */}
        <div className="mb-12 text-center">
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.4 }}
          >
            <BadgePill>Why MyThorneAI</BadgePill>
          </motion.div>

          <motion.h2
            initial={{ opacity: 0, y: 8 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.4, delay: 0.05 }}
            className="mt-6 text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[44px] lg:leading-[52px]"
          >
            More Than a <span className="text-[var(--marketing-gold)]">Prep Tool</span>
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: 8 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.4, delay: 0.1 }}
            className="mx-auto mt-4 max-w-[628px] text-lg text-gray-300"
          >
            See how MyThorneAI compares to traditional career prep approaches.
          </motion.p>
        </div>

        {/* Comparison table */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5 }}
          className="mx-auto max-w-[860px] overflow-hidden rounded-[20px] border border-white/[0.08] bg-white/[0.05] shadow-[0px_8px_32px_0px_rgba(13,27,75,0.06)]"
        >
          {/* Header row */}
          <div className="grid grid-cols-[2fr_1fr_1fr] bg-[var(--marketing-gold)] px-8 py-5">
            <div className="text-lg font-bold text-gray-200">Features</div>
            <div className="text-center text-lg font-bold text-white">
              MyThorneAI
            </div>
            <div className="text-center text-lg font-bold text-gray-200">
              Others
            </div>
          </div>

          {/* Data rows */}
          {comparisonRows.map((row, i) => (
            <div
              key={row.feature}
              className={`grid grid-cols-[2fr_1fr_1fr] px-8 py-4 ${
                i < comparisonRows.length - 1
                  ? "border-b border-[rgba(13,27,75,0.06)]"
                  : ""
              } bg-[var(--marketing-cream)]`}
            >
              <div className="text-sm font-medium text-[var(--marketing-navy)]">
                {row.feature}
              </div>
              <div className="flex items-center justify-center">
                <StatusIcon value={row.myThorne} />
              </div>
              <div className="flex items-center justify-center">
                <StatusIcon value={row.others} />
              </div>
            </div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

/* ─── Section 5: CTA ─────────────────────────────────── */

function CTASection() {
  return (
    <section className="px-6 py-16 sm:px-8 lg:px-12 lg:py-24">
      <div className="mx-auto max-w-3xl text-center">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4 }}
        >
          <BadgePill>Get Started</BadgePill>
        </motion.div>

        <motion.h2
          initial={{ opacity: 0, y: 8 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4, delay: 0.05 }}
          className="mt-6 text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl lg:text-[44px] lg:leading-[52px]"
        >
          Let&apos;s build your career confidence together
        </motion.h2>

        <motion.p
          initial={{ opacity: 0, y: 8 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="mx-auto mt-4 max-w-[628px] text-lg text-gray-600"
        >
          Join thousands of learners who are already building the skills and
          confidence to succeed in their careers.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4, delay: 0.15 }}
          className="mt-8"
        >
          <Button
            asChild
            className="rounded-lg bg-gradient-to-t from-[var(--marketing-blue-900)] to-[var(--marketing-blue-700)] px-8 py-3 text-white hover:opacity-90"
          >
            <Link href="/book-demo">
              Get Started Free
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </motion.div>
      </div>
    </section>
  );
}

/* ─── Main Component ─────────────────────────────────── */

export default function FeaturesPageClient() {
  return (
    <main>
      <HeroSection />
      <FeatureCardsSection />
      <BuildForLearnersSection />
      <WhyMyThorneAISection />
      <CTASection />
    </main>
  );
}
