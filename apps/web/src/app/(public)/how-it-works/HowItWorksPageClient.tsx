"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  TrendingUp,
  Headphones,
} from "lucide-react";
import { PublicFaqSection } from "@/components/public/PublicFaqSection";
import { journeySteps } from "@/components/public/journeySteps";
import { Button } from "@/components/ui/button";
import { PillBadge } from "@/components/public/PillBadge";
import type { PublicFaqItem } from "@/components/public/sharedFaqItems";

/* ────────────────────────────────────────────────
   DATA
   ──────────────────────────────────────────────── */

const processSteps = [
  {
    number: "01",
    title: "Upload Your Resume",
    description: "AI surfaces what's working and what's holding you back.",
  },
  {
    number: "02",
    title: "Train Your Speech",
    description:
      "Get instant AI feedback on pacing, clarity, and confidence.",
  },
  {
    number: "03",
    title: "Simulate Real Work",
    description:
      "Practice real workplace scenarios and build confidence to deliver.",
  },
  {
    number: "04",
    title: "Ace the Interview",
    description:
      "Full AI mock interview with real-time coaching and scoring.",
  },
  {
    number: "05",
    title: "Track Everything",
    description:
      "One dashboard for scores, progress, and next steps.",
  },
];

const whyItWorksCards = [
  {
    icon: Sparkles,
    title: "AI That Meets You Where You Are",
    description:
      "Unlike one-size-fits-all tools, MyThorneAI adapts to your background, goals, and pace — giving you the right challenge at the right moment.",
    variant: "light" as const,
  },
  {
    icon: RefreshCw,
    title: "Repetition Builds Confidence",
    description:
      "Confidence isn't a personality trait — it's a skill built through practice. Our daily session model ensures you improve session by session, not all at once.",
    variant: "dark" as const,
  },
  {
    icon: Headphones,
    title: "Feedback That Actually Helps",
    description:
      "Every piece of AI feedback is framed to be supportive and specific — not just a score, but actionable next steps you can apply immediately.",
    variant: "light" as const,
  },
];

const faqItems: readonly PublicFaqItem[] = [
  {
    question: "What is MyThorneAI?",
    answer:
      "MyThorneAI is an AI-powered career coaching platform that helps students build real-world skills through structured practice in interviews, communication, speech, and workplace scenarios — all in a calm, supportive environment.",
  },
  {
    question: "What standards is it aligned to?",
    answer:
      "MyThorneAI is aligned with transition readiness standards and workforce development frameworks used across multiple states, supporting IEP goals and career preparation milestones.",
  },
  {
    question: "What tools are included?",
    answer:
      "The platform includes AI Interview practice, Resume Analysis & Builder, Speech Coaching, and Work Simulations — each designed to build specific career-readiness skills.",
  },
  {
    question: "Who is it designed for?",
    answer:
      "MyThorneAI is designed for transition-age students (high school and post-secondary) who are building career readiness skills, particularly those in special education or transition programs.",
  },
  {
    question: "How does it fit into school schedules?",
    answer:
      "Sessions are designed to be completed in 15–30 minutes, making them easy to integrate into classroom periods, study halls, or after-school programs.",
  },
  {
    question: "Do teachers need training?",
    answer:
      "Minimal training is needed. The platform is designed to be intuitive for both students and educators, with built-in guidance and AI coaching that supports independent student use.",
  },
  {
    question: "What outcomes do students gain?",
    answer:
      "Students build measurable confidence in interviews, communication clarity, and workplace readiness — tracked through scores, streaks, and progress dashboards.",
  },
  {
    question: "How is student progress measured?",
    answer:
      "Each module generates detailed scores and AI feedback. Progress is tracked in a personal dashboard showing module completion, session history, streaks, and areas for improvement.",
  },
  {
    question: "Can it be used remotely?",
    answer:
      "Yes. MyThorneAI is fully web-based and works on any device with a browser and internet connection, making it ideal for remote, hybrid, and in-person learning environments.",
  },
];

/* ────────────────────────────────────────────────
   MAIN COMPONENT
   ──────────────────────────────────────────────── */

export function HowItWorksPageClient() {
  return (
    <main>
      <HeroSection />
      <JourneySection />
      <TheProcessSection />
      <WhyItWorksSection />
      <FAQSection />
      <CTASection />
    </main>
  );
}

/* ────────────────────────────────────────────────
   HERO SECTION
   ──────────────────────────────────────────────── */

function HeroSection() {
  return (
    <section className="relative -mt-[96px] overflow-hidden bg-[#172554] pt-[96px]">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 100.8% 41.4% at 50% 0%, rgba(51,93,211,0.28) 0%, transparent 72%)",
        }}
      />

      <div className="relative mx-auto flex max-w-[1440px] flex-col items-center gap-10 px-6 pb-12 pt-[120px] md:px-[100px]">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4 }}
        >
          <PillBadge variant="hero">How it Works</PillBadge>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.05 }}
          className="text-center"
        >
          <h2 className="text-[40px] font-bold leading-[1.12] tracking-[-1.12px] text-white md:text-[56px]">
            Five Steps to
            <br />
            <span className="text-[#d4a11d]">Workforce Readiness</span>
          </h2>
        </motion.div>

        <motion.p
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="max-w-[628px] text-center text-[18px] leading-[26px] text-[#e5e7eb]"
        >
          MyThorneAI guides you through a connected five-step process — turning
          daily practice into measurable career confidence.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.15 }}
          className="flex flex-wrap justify-center gap-4"
        >
          <Link href="/book-demo">
            <Button className="h-11 rounded-lg bg-gradient-to-t from-[#1e3a8a] to-[#335dd3] px-6 text-base font-normal text-white shadow-none hover:from-[#1e3a8a] hover:to-[#335dd3]">
              Get Started
              <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          </Link>
          <Link href="#process">
            <Button
              variant="outline"
              className="h-11 rounded-lg border-[rgba(242,243,253,0.5)] bg-transparent px-6 text-base font-normal text-white hover:bg-white/10 hover:text-white"
            >
              See Features
              <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          </Link>
        </motion.div>
      </div>
    </section>
  );
}

/* ────────────────────────────────────────────────
   THE PROCESS SECTION
   ──────────────────────────────────────────────── */

function TheProcessSection() {
  return (
    <section id="process" className="scroll-mt-28 bg-[#172554]">
      {/* Header */}
      <div className="mx-auto flex max-w-[1440px] flex-col items-center gap-10 px-6 py-10 md:px-[100px] md:py-[40px]">
        <PillBadge variant="hero">The Process</PillBadge>

        <h2 className="text-center text-[40px] font-bold leading-[1.12] tracking-[-1.12px] text-white md:text-[56px]">
          Your Path from{" "}
          <span className="text-[#d4a11d]">Practice to Confident</span>
        </h2>

        <p className="max-w-[628px] text-center text-[18px] leading-[26px] text-[#e5e7eb]">
          Each step builds on the last — so every session moves you closer to
          being truly career-ready.
        </p>
      </div>

      {/* Steps */}
      <div className="mx-auto max-w-[1440px] px-[50px] py-10">
        <div className="grid grid-cols-1 items-start gap-8 sm:grid-cols-2 lg:grid-cols-5 lg:gap-0">
          {processSteps.map((step, i) => (
            <motion.div
              key={step.number}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.08, duration: 0.4 }}
              className="relative flex flex-col items-center text-center"
            >
              {/* Connecting line */}
              {i < processSteps.length - 1 && (
                <div className="absolute left-[calc(50%+32px)] top-[32px] h-[2px] w-[calc(100%-64px)] bg-gradient-to-r from-[#e8a020] to-[rgba(232,160,32,0)]" />
              )}

              {/* Number circle */}
              <div className="relative z-10 flex h-16 w-16 items-center justify-center rounded-full bg-[#d4a11d] shadow-[0_0_0_8px_rgba(232,160,32,0.15)]">
                <span className="text-[28px] font-bold leading-none text-[#172554]">
                  {step.number}
                </span>
              </div>

              {/* Title */}
              <h3 className="mt-6 text-[18px] font-bold leading-[26px] text-white">
                {step.title}
              </h3>

              {/* Description */}
              <p className="mt-2 px-4 text-[12px] font-normal leading-[18px] text-[#e5e7eb]">
                {step.description}
              </p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ────────────────────────────────────────────────
   WHY IT WORKS SECTION
   ──────────────────────────────────────────────── */

function WhyItWorksSection() {
  return (
    <section className="bg-[#fff5e9] py-10">
      {/* Header */}
      <div className="mx-auto flex max-w-[1440px] flex-col items-center gap-10 px-6 py-[40px] md:px-[100px]">
        <PillBadge variant="hero">Why It Works</PillBadge>

        <h2 className="text-center text-[40px] font-bold leading-[1.12] tracking-[-1.12px] text-[#111827] md:text-[56px]">
          Built on <span className="text-[#d4a11d]">Proven Principles</span>
        </h2>

        <p className="max-w-[628px] text-center text-[18px] leading-[26px] text-[#4b5563]">
          The MyThorneAI method is grounded in how people actually build
          confidence — through repetition, feedback, and support.
        </p>
      </div>

      {/* Cards */}
      <div className="mx-auto grid max-w-[1100px] grid-cols-1 gap-6 px-6 pb-10 md:grid-cols-2 md:px-[50px] lg:grid-cols-3">
        {whyItWorksCards.map((card, i) => {
          const Icon = card.icon;
          const isLight = card.variant === "light";

          return (
            <motion.div
              key={card.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.1, duration: 0.4 }}
              className={`flex flex-col gap-[18px] rounded-2xl p-8 ${
                isLight ? "bg-[#f2f3fd]" : "bg-[#0d1b4b]"
              }`}
            >
              <div
                className={`flex h-10 w-10 items-center justify-center rounded-lg ${
                  isLight ? "bg-white" : "bg-white/10"
                }`}
              >
                <Icon
                  className={`h-5 w-5 ${
                    isLight ? "text-[#335dd3]" : "text-white"
                  }`}
                />
              </div>

              <div className="space-y-[10px]">
                <h3
                  className={`text-[18px] font-semibold leading-[26px] ${
                    isLight ? "text-[#111827]" : "text-white"
                  }`}
                >
                  {card.title}
                </h3>
                <p
                  className={`text-[14px] leading-[20px] ${
                    isLight ? "text-[#6b7a99]" : "text-[#e5e7eb]"
                  }`}
                >
                  {card.description}
                </p>
              </div>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}

/* ────────────────────────────────────────────────
   JOURNEY SECTION (from LandingPageClient.tsx)
   ──────────────────────────────────────────────── */

function JourneySection() {
  const shouldReduceMotion = useReducedMotion();
  const [activeStep, setActiveStep] = useState(0);
  const stepRefs = useRef<(HTMLDivElement | null)[]>([]);
  const totalSteps = journeySteps.length;
  const active = journeySteps[activeStep]!;
  const firstStep = journeySteps[0]!;
  const lastStep = journeySteps[totalSteps - 1]!;
  const StepIcon = active.icon;
  const progressPct = `${((activeStep + 1) / totalSteps) * 100}%`;

  useEffect(() => {
    const observers: IntersectionObserver[] = [];

    stepRefs.current.forEach((el, index) => {
      if (!el) return;
      const observer = new IntersectionObserver(
        ([entry]) => {
          if (entry?.isIntersecting) {
            setActiveStep(index);
          }
        },
        { rootMargin: "-50% 0px -50% 0px" },
      );
      observer.observe(el);
      observers.push(observer);
    });

    return () => observers.forEach((o) => o.disconnect());
  }, []);

  return (
    <section id="how-it-works" className="scroll-mt-28">
      <div
        className="relative bg-[#fff5e9]"
        style={{ height: `${totalSteps * 100}vh` }}
      >
        {journeySteps.map((step, i) => (
          <div
            key={step.step}
            ref={(el) => {
              stepRefs.current[i] = el;
            }}
            className="absolute left-0 w-full"
            style={{ top: `${i * 100}vh`, height: "100vh" }}
          />
        ))}

        <div className="sticky top-0 flex h-screen flex-col justify-center">
          <div className="mx-auto w-full max-w-6xl px-5 md:px-8 lg:px-10">
            <div className="grid w-full items-center gap-10 lg:grid-cols-[0.85fr_1.15fr]">
              <div className="relative min-h-48 md:min-h-64">
                {shouldReduceMotion ? (
                  <div className="space-y-4">
                    <div className="flex items-center gap-3">
                      <div className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#feebd2] text-[#694e09]">
                        <StepIcon className="h-5 w-5" />
                      </div>
                      <span className="text-sm font-semibold tracking-widest text-[#694e09] uppercase">
                        Step {active.step}
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[#694e09]">
                      {active.subtitle}
                    </p>
                    <h3 className="text-2xl font-semibold leading-[1.15] tracking-tight text-[#0f172a] sm:text-[30px] md:text-[34px] lg:text-[42px]">
                      {active.title}
                    </h3>
                    <p className="max-w-md text-[17px] leading-[1.55] text-[#475569] md:text-lg">
                      {active.description}
                    </p>
                    <div className="pt-1">
                      <Link href={active.href}>
                        <Button className="h-11 rounded-lg bg-gradient-to-t from-[#1e3a8a] to-[#335dd3] px-7 text-base font-medium text-white shadow-none hover:from-[#1e3a8a] hover:to-[#335dd3]">
                          Try It Now
                          <ArrowRight className="ml-1 h-4 w-4" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                ) : (
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={active.step}
                      initial={{ opacity: 0, y: 40 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -30 }}
                      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                      className="space-y-4"
                    >
                      <div className="flex items-center gap-3">
                        <div className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-[#feebd2] text-[#694e09]">
                          <StepIcon className="h-5 w-5" />
                        </div>
                        <span className="text-sm font-semibold tracking-widest text-[#694e09] uppercase">
                          Step {active.step}
                        </span>
                      </div>

                      <p className="text-sm font-medium text-[#694e09]">
                        {active.subtitle}
                      </p>

                      <h3 className="text-2xl font-semibold leading-[1.15] tracking-tight text-[#0f172a] sm:text-[30px] md:text-[34px] lg:text-[42px]">
                        {active.title}
                      </h3>
                      <p className="max-w-md text-[17px] leading-[1.55] text-[#475569] md:text-lg">
                        {active.description}
                      </p>
                      <div className="pt-1">
                        <Link href={active.href}>
                          <Button className="h-11 rounded-lg bg-gradient-to-t from-[#1e3a8a] to-[#335dd3] px-7 text-base font-medium text-white shadow-none hover:from-[#1e3a8a] hover:to-[#335dd3]">
                            Try It Now
                            <ArrowRight className="ml-1 h-4 w-4" />
                          </Button>
                        </Link>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                )}
              </div>

              <div className="relative">
                {shouldReduceMotion ? (
                  <div className="rounded-2xl bg-[#feebd2] px-5 py-6 md:px-7 md:py-8">
                    <div className="rounded-2xl border border-white bg-[#f8fafc] p-5 md:p-6">
                      <div className="flex items-start gap-4">
                        <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#edf1ff] text-[#335dd3]">
                          <StepIcon className="h-5 w-5" />
                        </div>
                        <div className="space-y-1">
                          <h4 className="text-lg font-semibold text-[#0f172a] md:text-xl">
                            {active.title}
                          </h4>
                          <div className="flex flex-wrap items-baseline gap-1.5">
                            <span className="text-4xl font-semibold leading-none text-[#335dd3]">
                              {active.score}
                            </span>
                            <span className="text-lg text-[#475569]">/100</span>
                            <span
                              className={`ml-1 rounded-full px-3 py-0.5 text-xs font-medium ${active.statusColor}`}
                            >
                              {active.statusText}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ) : (
                  <AnimatePresence mode="wait">
                    <motion.div
                      key={`card-${active.step}`}
                      initial={{ opacity: 0, y: 30, scale: 0.97 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: -20, scale: 0.97 }}
                      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                      className="rounded-2xl bg-[#feebd2] px-5 py-6 md:px-7 md:py-8"
                    >
                      <div className="rounded-2xl border border-white bg-[#f8fafc] p-5 md:p-6">
                        <div className="flex items-start gap-4">
                          <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#edf1ff] text-[#335dd3]">
                            <StepIcon className="h-5 w-5" />
                          </div>
                          <div className="space-y-1">
                            <h4 className="text-lg font-semibold text-[#0f172a] md:text-xl">
                              {active.title}
                            </h4>
                            <div className="flex flex-wrap items-baseline gap-1.5">
                              <span className="text-4xl font-semibold leading-none text-[#335dd3]">
                                {active.score}
                              </span>
                              <span className="text-lg text-[#475569]">
                                /100
                              </span>
                              <span
                                className={`ml-1 rounded-full px-3 py-0.5 text-xs font-medium ${active.statusColor}`}
                              >
                                {active.statusText}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-5 rounded-xl bg-[#f8f9fd] p-4">
                          <p className="text-lg font-semibold text-[#0f172a]">
                            AI Coach Feedback
                          </p>
                          <ul className="mt-3 space-y-2.5">
                            {active.feedback[0] && (
                              <li className="flex items-center gap-2.5 text-[15px] text-[#334155]">
                                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#49a259]" />
                                <span>{active.feedback[0]}</span>
                              </li>
                            )}
                            {active.feedback[1] && (
                              <li className="flex items-center gap-2.5 text-[15px] text-[#334155]">
                                <AlertCircle className="h-5 w-5 shrink-0 text-[#335dd3]" />
                                <span>{active.feedback[1]}</span>
                              </li>
                            )}
                          </ul>
                        </div>

                        <motion.div
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: 0.12, duration: 0.25 }}
                          className="mt-4 flex items-center gap-3 rounded-xl border border-[#e4e7f3] bg-[#f5f6fb] px-4 py-3"
                        >
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#335dd3]/10">
                            <TrendingUp className="h-4 w-4 text-[#335dd3]" />
                          </div>
                          <div className="flex flex-1 items-center justify-between gap-3 overflow-x-auto">
                            {active.visualMetrics.map((metric) => (
                              <div key={metric.label} className="min-w-0 text-center">
                                <p className="text-[11px] font-medium uppercase tracking-wide text-[#6b7a99]">
                                  {metric.label}
                                </p>
                                <p className="text-sm font-semibold text-[#0f172a]">
                                  {metric.value}
                                </p>
                              </div>
                            ))}
                          </div>
                          <span className="shrink-0 rounded-full bg-[#d8f1de] px-2.5 py-0.5 text-[11px] font-semibold text-[#2f8f4b]">
                            {active.visualLabel}
                          </span>
                        </motion.div>
                      </div>
                    </motion.div>
                  </AnimatePresence>
                )}

                <div className="absolute -right-12 top-1/2 hidden -translate-y-1/2 lg:flex">
                  <div className="flex h-80 flex-col items-center justify-between">
                    <span className="text-3xl font-medium leading-none text-[#0f172a]">
                      {firstStep.step}
                    </span>
                    <div className="relative my-3 h-56 w-1.5 rounded-full bg-[#d7dced]">
                      <motion.div
                        className="absolute inset-x-0 top-0 rounded-full bg-[#335dd3]"
                        animate={{ height: progressPct }}
                        transition={{
                          duration: 0.225,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                      />
                      {journeySteps.map((step, index) => (
                        <div
                          key={step.step}
                          className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2"
                          style={{ top: `${(index / (totalSteps - 1)) * 100}%` }}
                        >
                          <div
                            className={`h-3.5 w-3.5 rounded-full border-2 border-[#335dd3] transition-colors duration-300 ${
                              activeStep >= index ? "bg-[#335dd3]" : "bg-white"
                            }`}
                          />
                        </div>
                      ))}
                    </div>
                    <span className="text-3xl font-medium leading-none text-[#0f172a]">
                      {lastStep.step}
                    </span>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-center gap-2 lg:hidden">
                  {journeySteps.map((step, index) => (
                    <div
                      key={step.step}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        activeStep === index
                          ? "w-7 bg-[#335dd3]"
                          : "w-2 bg-[#d7dced]"
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ────────────────────────────────────────────────
   FAQ SECTION
   ──────────────────────────────────────────────── */

function FAQSection() {
  return (
    <PublicFaqSection
      items={faqItems}
      badge="Got Questions?"
      iconVariant="plus"
      title={
        <>
          Frequently Asked <span className="text-[#d4a11d]">Questions?</span>
        </>
      }
      classes={{
        section: "bg-[#0e2053]",
        container:
          "mx-auto flex max-w-[1440px] flex-col items-center gap-20 px-[50px] py-[40px]",
        header: "flex flex-col items-center gap-10",
        title:
          "text-center text-[40px] font-bold leading-[1.12] tracking-[-1.12px] text-white md:text-[56px]",
        list: "flex w-full max-w-[875px] flex-col gap-4",
        accordion: "flex flex-col gap-4",
        item: "overflow-hidden rounded-xl border border-[#e4e7fb] bg-white px-0",
        trigger:
          "flex w-full items-center gap-3 px-5 py-3.5 text-left hover:no-underline [&>svg]:hidden",
        answer: "border-t border-[#e4e7fb] px-5 py-4 pl-[76px] text-[14px] leading-[23px] text-[#475569]",
        numberBadge:
          "flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-[10px] bg-[#e0e7ff]",
        numberText:
          "bg-gradient-to-t from-[#335dd3] to-[#1e3a8a] bg-clip-text text-[17px] font-bold leading-none text-transparent",
        question:
          "flex-1 text-[14px] font-semibold tracking-[-0.28px] text-[#111827]",
        icon: "faq-icon h-6 w-6 shrink-0 text-[#6b7a99] transition-transform duration-300",
      }}
    />
  );
}

/* ────────────────────────────────────────────────
   CTA SECTION
   ──────────────────────────────────────────────── */

function CTASection() {
  return (
    <section className="bg-[#fff5e9]">
      <div className="mx-auto max-w-[1440px] px-6 py-20 md:px-[100px]">
        <div className="flex flex-col items-center gap-10 rounded-[20px] bg-gradient-to-t from-[#1e3a8a] to-[#335dd3] px-6 py-10 md:px-[100px]">
          <PillBadge variant="hero">Get Started</PillBadge>

          <h2 className="text-center text-[40px] font-bold leading-[1.12] tracking-[-1.12px] text-white md:text-[56px]">
            Don&apos;t just learn for the
            <br />
            future. Practice for it.
          </h2>

          <p className="max-w-[628px] text-center text-[18px] leading-[26px] text-[#cbd5e1]">
            Book a free consultation, explore the platform, or just say hello.
            We&apos;re here to help you take the next step.
          </p>

          <Link href="/book-demo">
            <Button className="h-11 rounded-lg bg-[#fff5e9] px-6 text-base font-normal text-[#473404] shadow-none hover:bg-[#fff5e9]/90">
              Try MyThorneAI Now
              <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          </Link>
        </div>
      </div>
    </section>
  );
}
