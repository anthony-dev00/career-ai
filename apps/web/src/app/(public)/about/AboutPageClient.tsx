"use client";

import { useRef, useState, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useReducedMotion, AnimatePresence } from "motion/react";
import {
  ArrowRight,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PublicFaqSection } from "@/components/public/PublicFaqSection";
import { sharedFaqItems } from "@/components/public/sharedFaqItems";

const whyChooseFeatures = [
  {
    iconSrc: "/images/about/briefcase-icon.svg",
    title: "TEKS + Common Core Aligned Curriculum",
    subtitle: "Fully aligned to:",
    bullets: [
      "Texas Essential Knowledge and Skills (TEKS)",
      "Common Core State Standards (CCSS)",
    ],
  },
  {
    iconSrc: "/images/about/ranking-icon.svg",
    title: "Real-World Skill Development",
    subtitle: "Students don\u2019t just learn\u2014they produce:",
    bullets: [
      "Resume Builder & Analysis",
      "Interview responses",
      "Presentations",
      "Job simulations",
    ],
  },
  {
    iconSrc: "/images/about/ai-bot-icon.svg",
    title: "AI-Powered Learning Experience",
    subtitle: "Students actively learn and practice using:",
    bullets: [
      "Resume Builder & Analysis",
      "AI Interview Training",
      "Speech Coach",
      "Work Simulations",
    ],
  },
  {
    iconSrc: "/images/about/teamwork-icon.svg",
    title: "Built for Transition & Workforce Readiness",
    subtitle: "Designed for students preparing for:",
    bullets: [
      "Employment",
      "Postsecondary education",
      "Independent living",
    ],
  },
];

type Testimonial = {
  heading: [string, string];
  quote: string;
  name: string;
  role: string;
  artSrc: string;
  artAlt: string;
  videoUrl?: string;
  thumbnailUrl?: string;
};

type TestimonyTag = {
  label: string;
  tone: "blue" | "gold" | "lavender" | "cream";
  iconSrc: string;
};

const testimonials: Testimonial[] = [
  {
    heading: ["Where expertise", "finds purpose"],
    quote:
      "I fully endorse this software and program, especially the\u2014the \u2018real-world scenarios,\u2019 as they call them. It will show the child exactly what it would be like to work in a certain field and give them real-world experiences before they enter the market.",
    name: "Pre-ETS Specialist",
    role: "Vocational Rehabilitation",
    artSrc: "/images/about/testimonials/expertise-illustration.webp",
    artAlt: "Deana Downs testimonial video",
    videoUrl:
      "https://customer-cpmgysqr5t4mljti.cloudflarestream.com/94d6a63016206b255c29ac95841e6499/iframe?preload=true&autoplay=true",
    thumbnailUrl:
      "https://customer-cpmgysqr5t4mljti.cloudflarestream.com/94d6a63016206b255c29ac95841e6499/thumbnails/thumbnail.jpg?height=600",
  },
  {
    heading: ["Exploring daily life", "in tech"],
    quote:
      "I enjoy using my Thorne AI because there are many simulations of different career paths you can choose, so you can see the daily life of what they do. Honestly, the real-world tasks helped ensure that I want to go into software development.",
    name: "Student",
    role: "Software Development Pathway",
    artSrc: "/images/about/testimonials/exposure-illustration.webp",
    artAlt: "Lauren Lujan testimonial video",
    videoUrl:
      "https://customer-cpmgysqr5t4mljti.cloudflarestream.com/ef428f8e3cfb2d78b1115f0b5c11ed20/iframe?preload=true&autoplay=true",
    thumbnailUrl:
      "https://customer-cpmgysqr5t4mljti.cloudflarestream.com/ef428f8e3cfb2d78b1115f0b5c11ed20/thumbnails/thumbnail.jpg?height=600",
  },
  {
    heading: ["Confidence for", "the workforce"],
    quote:
      "Honestly, it\u2019s probably one of the best AI apps I\u2019ve ever used. As a chemical engineering major, this software really helped me out a lot with interview prep and the general things I\u2019ll be experiencing on the job. I feel way more confident going into the next few years.",
    name: "Student",
    role: "Chemical Engineering Major",
    artSrc: "/images/about/testimonials/exposure-illustration.webp",
    artAlt: "Mason Williams testimonial video",
    videoUrl:
      "https://customer-cpmgysqr5t4mljti.cloudflarestream.com/e4fdb991bc33099316372bb1279016e4/iframe?preload=true&autoplay=true",
    thumbnailUrl:
      "https://customer-cpmgysqr5t4mljti.cloudflarestream.com/e4fdb991bc33099316372bb1279016e4/thumbnails/thumbnail.jpg?height=600",
  },
];

const testimonyToneClasses: Record<TestimonyTag["tone"], string> = {
  blue: "bg-(--marketing-blue-400)",
  gold: "bg-(--marketing-gold-soft)",
  lavender: "bg-(--marketing-blue-200)",
  cream: "bg-(--marketing-cream-deep)",
};

const testimonyTags: TestimonyTag[] = [
  {
    label: "creative careers",
    tone: "cream",
    iconSrc: "/images/about/testimonials/icons/creative-careers.svg",
  },
  {
    label: "public service",
    tone: "lavender",
    iconSrc: "/images/about/testimonials/icons/public-service.svg",
  },
  {
    label: "skilled trades",
    tone: "gold",
    iconSrc: "/images/about/testimonials/icons/skilled-trades.svg",
  },
  {
    label: "healthcare",
    tone: "blue",
    iconSrc: "/images/about/testimonials/icons/healthcare.svg",
  },
  {
    label: "engineering",
    tone: "gold",
    iconSrc: "/images/about/testimonials/icons/engineering.svg",
  },
  {
    label: "hospitality",
    tone: "cream",
    iconSrc: "/images/about/testimonials/icons/hospitality.svg",
  },
  {
    label: "information technology",
    tone: "blue",
    iconSrc: "/images/about/testimonials/icons/information-technology.svg",
  },
  {
    label: "education",
    tone: "cream",
    iconSrc: "/images/about/testimonials/icons/education.svg",
  },
  {
    label: "business",
    tone: "gold",
    iconSrc: "/images/about/testimonials/icons/business.svg",
  },
];

const teamRoles = [
  "AI & Software Developers",
  "UI/UX Designers (Student-Centered Design)",
  "Curriculum & Workforce Specialists",
  "Sales & Partnerships Team",
  "Customer Success & Implementation Support",
];

const missionVisionCards = {
  mission: {
    title: "Our Mission",
    body: "To democratize career excellence by providing AI-driven, real-world simulations that build not just knowledge, but true workforce confidence.",
    iconSrc: "/images/about/target-icon.svg",
    illustrationSrc: "/images/about/mission-vision/mission-card-illustration.svg",
    imageSrc: "/images/about/mission-vision/mission-photo.webp",
    imageAlt:
      "Learners collaborating around a career simulation workstation.",
  },
  vision: {
    title: "Our Vision",
    body: 'Traditional education often leaves learners "job-ready" on paper but "experience-poor" in practice. We saw a need for a safe, intelligent space where students and career-shifters could fail fast, learn faster, and emerge with the confidence to lead.',
    iconSrc: "/images/about/mission-vision/vision-earth-fill.svg",
    illustrationSrc: "/images/about/mission-vision/vision-card-illustration.svg",
    imageSrc: "/images/about/mission-vision/vision-photo.webp",
    imageAlt:
      "Students moving from lecture-style learning into hands-on career practice.",
  },
};

const sectionBadgeClass =
  "inline-flex items-center gap-2 rounded-3xl border border-(--marketing-border) bg-(--marketing-blue-50) px-4.25 py-2.25";
const sectionBadgeLabelClass =
  "bg-linear-to-t from-(--marketing-blue-700) to-(--marketing-blue-900) bg-clip-text text-sm leading-5 text-transparent";
const lightSectionHeadingClass =
  "text-center text-4xl font-bold leading-[1.1] tracking-tight text-(--marketing-text) md:text-5xl";
const darkSectionHeadingClass =
  "text-center text-4xl font-bold leading-[1.1] tracking-tight text-white md:text-5xl";
const lightSectionBodyClass =
  "max-w-[628px] text-center text-lg leading-[26px] text-(--marketing-text-muted)";
const darkSectionBodyClass =
  "max-w-[628px] text-center text-[18px] leading-[26px] text-(--color-gray-200)";
const darkPanelClass =
  "rounded-2xl border border-[#282d45] bg-(--marketing-navy-deep) shadow-[0_18px_60px_rgba(5,10,24,0.2)]";

function PillBadge({
  children,
  variant = "default",
}: {
  children: React.ReactNode;
  variant?: "default" | "hero";
}) {
  if (variant === "hero") {
    return (
      <div className="inline-flex items-center gap-2 rounded-full border border-white/35 bg-white px-4.25 py-2.25 shadow-sm">
        <Sparkles
          className="h-4 w-4 shrink-0 text-(--marketing-blue-700)"
          strokeWidth={2}
          aria-hidden
        />
        <span className="text-sm font-medium leading-5 text-(--marketing-blue-700)">
          {children}
        </span>
      </div>
    );
  }
  return (
    <div className="inline-flex items-center gap-2 rounded-3xl border border-(--marketing-border) bg-(--marketing-blue-50) px-4.25 py-2.25">
      <div className="h-4 w-4 rounded-full bg-linear-to-t from-(--marketing-blue-700) to-(--marketing-blue-900)" />
      <span className="bg-linear-to-t from-(--marketing-blue-700) to-(--marketing-blue-900) bg-clip-text text-sm font-normal leading-5 text-transparent">
        {children}
      </span>
    </div>
  );
}

export function AboutPageClient() {
  return (
    <main>
      <HeroSection />
      <WhyChooseSection />
      <MissionVisionSection />
      <TestimonialsSection />
      <OurTeamSection />
      <FaqSection />
      <CtaSection />
    </main>
  );
}

function HeroSection() {
  return (
    <section className="relative -mt-24 overflow-hidden bg-(--marketing-navy-deep) pt-24">
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 100.8% 41.4% at 50% 0%, rgba(51,93,211,0.28) 0%, transparent 72%)",
        }}
      />

      <div className="relative mx-auto flex max-w-360 flex-col items-center gap-10 px-6 pb-16 pt-35 md:px-25">
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4 }}
        >
          <PillBadge variant="hero">About MyThorneAI</PillBadge>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.05 }}
          className="text-center"
        >
            <h1 className="text-4xl font-bold leading-[1.1] tracking-tight text-white sm:text-5xl md:text-5xl">
            Built for Real Learners.
            <br />
            <span className="text-(--marketing-gold)">
              Engineered for Workforce Readiness.
            </span>
          </h1>
        </motion.div>

        <motion.p
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="max-w-157 text-center text-lg leading-6.5 text-(--color-gray-200)"
        >
          MyThorneAI combines real-world transition expertise with structured AI
          training to help students build confidence, communication skills, and
          measurable job readiness.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.15 }}
          className="flex flex-wrap justify-center gap-4"
        >
          <Link href="/book-demo">
              <Button className="h-11 rounded-lg bg-linear-to-t from-(--marketing-blue-900) to-(--marketing-blue-700) px-6 text-base font-normal text-white shadow-none hover:from-(--marketing-blue-900) hover:to-(--marketing-blue-700)">
              Start Practicing
              <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          </Link>
          <Link href="/#features">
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

function WhyChooseSection() {
  return (
    <section className="bg-(--marketing-cream) py-10">
      <div className="relative flex flex-col items-center gap-10 px-6 py-10 md:px-25">
        <PillBadge>Why Us?</PillBadge>

        <h2 className={lightSectionHeadingClass}>
          Why Choose <span className="text-(--marketing-gold)">MyThorneAI</span>
        </h2>

        <p className={lightSectionBodyClass}>
          MyThorneAI is a comprehensive, standards-aligned career readiness
          platform that prepares students for real-world success through
          AI-powered learning and practice.
        </p>

        <Image
          src="/images/about/stars.svg"
          alt=""
          width={232}
          height={131}
          className="pointer-events-none absolute left-18.75 top-19.5 hidden xl:block"
          aria-hidden
        />
        <Image
          src="/images/about/stars.svg"
          alt=""
          width={232}
          height={131}
          className="pointer-events-none absolute right-17.75 top-21.5 hidden xl:block"
          aria-hidden
        />
      </div>

        <div className="flex justify-center px-12.5">
          <div className="relative flex h-auto min-h-161 w-full max-w-360 flex-col items-center justify-center overflow-visible">
            <div className="relative hidden size-128 md:block">
              <div className="absolute inset-[28px_32px_36px_32px] overflow-hidden rounded-full">
                <div className="relative size-112 overflow-hidden">
                <Image
                  src="/images/about/central-fill.svg"
                  alt=""
                  width={1459}
                  height={775}
                  className="pointer-events-none absolute -left-126.25 top-0 h-193.75 w-364.75 max-w-none"
                  aria-hidden
                />
              </div>
            </div>

              <div className="absolute bottom-88.25 left-97.5 z-20 size-22 overflow-hidden rounded-full border border-[#e9ebf1] shadow-[0_0_0_4px_white,0_12px_96px_rgba(6,11,19,0.1)]">
              <div className="relative size-full">
                <Image
                  src="/images/about/flash-badge-bg.svg"
                  alt=""
                  fill
                  className="object-cover"
                  aria-hidden
                />
                  <div className="absolute left-1/2 top-1/2 size-12 -translate-x-1/2 -translate-y-1/2">
                  <Image
                    src="/images/about/flash-icon.svg"
                    alt=""
                    fill
                    className="object-contain"
                    aria-hidden
                  />
                </div>
              </div>
            </div>

            <div className="absolute -left-2.75 -top-3.5 z-10 w-72.5 overflow-visible rounded-lg border-[1.5px] border-(--marketing-blue-200) bg-linear-to-t from-(--marketing-blue-900) to-(--marketing-blue-700) p-3.5 shadow-[0_4px_40px_rgba(78,113,232,0.15)]">
              <div className="flex items-center gap-2">
                <div className="relative size-10">
                  <Image
                    src="/images/about/sparkle-icon.svg"
                    alt=""
                    fill
                    className="object-contain"
                    aria-hidden
                  />
                </div>
                <p className="text-xl font-bold tracking-tight text-white">
                  Coach Tip
                </p>
              </div>
              <div className="my-3 h-px w-full">
                <Image
                  src="/images/about/divider-line.svg"
                  alt=""
                  width={260}
                  height={1}
                  className="w-full"
                  aria-hidden
                />
              </div>
              <div className="space-y-3.75 text-sm leading-6 text-white">
                <p>Take one calm breath before you start speaking.</p>
                <p>
                  It helps your mind slow down and your words come out more
                  clearly.
                </p>
              </div>
              <div className="absolute left-[299.5px] top-[17.22px] size-3 rounded-full bg-(--marketing-blue-700)/30" aria-hidden />
              <div className="absolute left-[389.5px] top-[50.66px] size-2.5 rounded-full bg-(--marketing-blue-700)/25" aria-hidden />
              <div className="absolute left-[357.5px] top-[101.22px] size-2 rounded-full bg-(--marketing-blue-700)/20" aria-hidden />
              <div className="absolute left-[236.5px] top-[48.22px] size-2 rounded-full bg-(--marketing-blue-700)/20" aria-hidden />
            </div>

            <div
              className="absolute bottom-9 right-0 z-10 w-102.75 overflow-visible rounded-lg border-[1.5px] border-(--marketing-blue-200) shadow-[0_4px_40px_rgba(78,113,232,0.15)]"
              style={{
                backgroundImage:
                  "linear-gradient(166deg, #bfdbfe 41.6%, #eff6ff 96.8%)",
              }}
            >
              <div
                className="flex items-center gap-2 border-b border-(--marketing-border) p-4"
                style={{
                  backgroundImage:
                    "linear-gradient(176deg, #bfdbfe 41.6%, #eff6ff 96.8%)",
                }}
              >
                <div className="relative size-10">
                  <Image
                    src="/images/about/target-icon.svg"
                    alt=""
                    fill
                    className="object-contain"
                    aria-hidden
                  />
                </div>
                <p className="text-xl font-bold tracking-tight text-[#0e2053]">
                  Today&apos;s Target
                </p>
              </div>

              <div className="p-4">
                <div className="flex items-center gap-3">
                  <div className="rounded-lg bg-(--marketing-border) p-3">
                    <div className="relative size-12">
                      <Image
                        src="/images/about/ai-icon-group.svg"
                        alt="AI"
                        fill
                        className="object-contain"
                        aria-hidden
                      />
                    </div>
                  </div>
                  <div className="space-y-1.25">
                    <p className="text-sm text-[#334155]">Practice</p>
                    <p className="text-xl font-bold tracking-tight text-[#284bad]">
                      AI Interview Question
                    </p>
                    <div className="space-y-1.25">
                      <p className="text-sm text-[#334155]">
                        Next Recommendation
                      </p>
                      <p className="text-xs text-(--marketing-text-muted)">
                        Simulation Call rubrics
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="absolute right-0 top-10 h-43.75 w-34.75 pointer-events-none">
                <Image
                  src="/images/about/person-illustration.png"
                  alt=""
                  fill
                  className="object-cover"
                  aria-hidden
                />
              </div>
              <div className="absolute left-79.25 top-2.25 size-3 rounded-full bg-(--marketing-blue-700)/30" aria-hidden />
              <div className="absolute left-101.75 top-10.5 size-2.5 rounded-full bg-(--marketing-blue-700)/25" aria-hidden />
              <div className="absolute left-88.5 top-18.25 size-2 rounded-full bg-(--marketing-blue-700)/20" aria-hidden />
              <div className="absolute left-55.75 top-17.25 size-2 rounded-full bg-(--marketing-blue-700)/20" aria-hidden />
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.4 }}
            className="absolute left-8.25 top-7.5 hidden w-70.5 md:block"
          >
            <FeatureCard feature={whyChooseFeatures[0]!} />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.1, duration: 0.4 }}
            className="absolute right-8.25 top-5.5 hidden w-70.5 md:block"
          >
            <FeatureCard feature={whyChooseFeatures[1]!} />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.2, duration: 0.4 }}
            className="absolute left-8 top-88 hidden w-70.5 md:block"
          >
            <FeatureCard feature={whyChooseFeatures[2]!} />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: 0.3, duration: 0.4 }}
            className="absolute right-8.25 top-86.5 hidden w-70.5 md:block"
          >
            <FeatureCard feature={whyChooseFeatures[3]!} />
          </motion.div>

          <div className="grid w-full grid-cols-1 gap-6 md:hidden">
            {whyChooseFeatures.map((feature, i) => (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.1, duration: 0.4 }}
              >
                <FeatureCard feature={feature} />
              </motion.div>
            ))}
          </div>

          <div className="mt-8 w-full rounded-lg bg-linear-to-t from-(--marketing-blue-900) to-(--marketing-blue-700) p-4 md:hidden">
            <div className="flex items-center gap-2">
              <div className="inline-flex size-10 items-center justify-center rounded-full bg-white/20">
                <Sparkles className="h-5 w-5 text-white" />
              </div>
              <p className="text-xl font-bold tracking-tight text-white">
                Coach Tip
              </p>
            </div>
            <div className="my-3 h-px bg-white/20" />
            <div className="space-y-3.75 text-sm leading-6 text-white">
              <p>Take one calm breath before you start speaking.</p>
              <p>
                It helps your mind slow down and your words come out more
                clearly.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function FeatureCard({
  feature,
}: {
  feature: {
    iconSrc: string;
    title: string;
    subtitle: string;
    bullets: string[];
  };
}) {
  return (
    <div className="flex flex-col gap-4">
      <div className="relative flex size-14 items-center justify-center rounded-3xl bg-white p-2">
        <Image
          src={feature.iconSrc}
          alt=""
          width={35}
          height={35}
          className="object-contain"
          aria-hidden
        />
        <div className="absolute inset-0 rounded-3xl border border-[#e9ebf1]" />
      </div>
      <div className="space-y-4">
        <p className="text-base font-medium leading-6 text-(--marketing-text)">
          {feature.title}
        </p>
        <div className="space-y-0.5 text-sm leading-6 text-(--marketing-text-muted) tracking-tight">
          <p>{feature.subtitle}</p>
          <ul className="list-disc pl-5">
            {feature.bullets.map((b) => (
              <li key={b}>{b}</li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

function MissionVisionSection() {
  return (
    <section className="relative overflow-hidden bg-(--marketing-cream-deep) py-10">
      <div
        className="pointer-events-none absolute inset-x-0 -top-0.5 h-48 opacity-70"
        aria-hidden
        style={{
          backgroundImage:
            "linear-gradient(rgba(212,161,29,0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(212,161,29,0.12) 1px, transparent 1px)",
          backgroundSize: "32px 32px",
          maskImage:
            "linear-gradient(to bottom, rgba(0,0,0,0.82), rgba(0,0,0,0.18), transparent)",
        }}
      />

      <div className="relative mx-auto flex max-w-360 flex-col items-center gap-10 px-6 py-10 md:px-25">
        <div className={sectionBadgeClass}>
          <Sparkles
            className="h-4 w-4 shrink-0 text-(--marketing-blue-700)"
            strokeWidth={1.8}
            aria-hidden
          />
          <span className={sectionBadgeLabelClass}>
            Mission and Vision
          </span>
        </div>

        <h2 className={`${lightSectionHeadingClass} max-w-310 md:leading-17`}>
          Empowering the Next Generation of{" "}
          <span className="text-(--marketing-gold)">Professionals</span>
        </h2>

        <p className={lightSectionBodyClass}>
          In an era where technology moves faster than traditional curricula,
          we provide the bridge.
        </p>
      </div>

      <div className="relative mx-auto flex max-w-360 justify-center px-6 py-10 md:px-12">
        <div className="flex w-full max-w-252 flex-col gap-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-stretch lg:justify-between">
            <MissionVisionContentCard
              {...missionVisionCards.mission}
              animationOffset={-20}
            />
            <MissionVisionImageCard
              src={missionVisionCards.mission.imageSrc}
              alt={missionVisionCards.mission.imageAlt}
              animationOffset={20}
            />
          </div>

          <div className="flex flex-col gap-6 lg:flex-row lg:items-stretch lg:justify-between">
            <MissionVisionImageCard
              src={missionVisionCards.vision.imageSrc}
              alt={missionVisionCards.vision.imageAlt}
              animationOffset={-20}
            />
            <MissionVisionContentCard
              {...missionVisionCards.vision}
              animationOffset={20}
            />
          </div>
        </div>
      </div>
    </section>
  );
}

function MissionVisionContentCard({
  title,
  body,
  iconSrc,
  illustrationSrc,
  animationOffset,
}: {
  title: string;
  body: string;
  iconSrc: string;
  illustrationSrc: string;
  animationOffset: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, x: animationOffset }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.45 }}
      className="relative min-h-[311.8px] w-full overflow-hidden rounded-lg border border-white shadow-[0_8px_40px_rgba(6,11,19,0.04),0_0_0_4px_white] lg:w-174"
      style={{ backgroundColor: "var(--marketing-border)" }}
    >
      <div className="absolute inset-y-18 -right-20 w-77 overflow-hidden">
        <Image
          src={illustrationSrc}
          alt=""
          fill
          className="object-contain object-center"
          aria-hidden
        />
      </div>

      <div className="relative z-10 flex h-full flex-col gap-5.5 px-8 py-8 md:px-10 md:py-10">
        <div className="flex items-center gap-4">
          <div className="relative flex size-14 items-center justify-center rounded-3xl bg-white p-2 shadow-[0_1px_2px_rgba(17,24,39,0.04)]">
            <Image
              src={iconSrc}
              alt=""
              width={40}
              height={40}
              className="object-contain"
              aria-hidden
            />
            <div className="absolute inset-0 rounded-3xl border border-[#e9ebf1]" />
          </div>
          <h3 className="text-2xl font-medium leading-8 tracking-tight text-(--marketing-text)">
            {title}
          </h3>
        </div>

        <p className="max-w-119 text-base leading-8 tracking-tight text-(--marketing-text-muted)">
          {body}
        </p>

        <div className="mt-auto">
          <Link href="/book-demo">
            <Button className="h-11 rounded-lg bg-linear-to-t from-(--marketing-blue-900) to-(--marketing-blue-700) px-6 text-base font-normal text-[#f5f7fa] shadow-none hover:from-(--marketing-blue-900) hover:to-(--marketing-blue-700)">
              Start Your Journey Now
              <ArrowRight className="ml-1.75 h-4 w-4" />
            </Button>
          </Link>
        </div>
      </div>
    </motion.div>
  );
}

function MissionVisionImageCard({
  src,
  alt,
  animationOffset,
}: {
  src: string;
  alt: string;
  animationOffset: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, x: animationOffset }}
      whileInView={{ opacity: 1, x: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.45 }}
      className="relative h-[311.8px] w-full overflow-hidden rounded-lg border border-white shadow-[0_8px_40px_rgba(6,11,19,0.04),0_0_0_4px_white] lg:w-70"
    >
      <Image src={src} alt={alt} fill className="object-cover" />
      <div className="absolute inset-0 rounded-[12px] border border-[#e9ebf1]" />
    </motion.div>
  );
}

function TestimonialsSection() {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const shouldReduceMotion = useReducedMotion();
  const [activeVideoUrl, setActiveVideoUrl] = useState<string | null>(null);
  const tagRows = [
    testimonyTags,
    [...testimonyTags.slice(3), ...testimonyTags.slice(0, 3)],
  ];

  const scroll = (dir: "left" | "right") => {
    const container = scrollRef.current;
    if (!container) return;

    const firstCard = container.querySelector<HTMLElement>("[data-testimony-card]");
    const cardWidth = firstCard?.offsetWidth ?? 467;
    const gap = 20;
    const amount = dir === "left" ? -(cardWidth + gap) : cardWidth + gap;
    container.scrollBy({ left: amount, behavior: "smooth" });
  };

  const openVideo = useCallback((url: string) => {
    setActiveVideoUrl(url);
    document.body.style.overflow = "hidden";
  }, []);

  const closeVideo = useCallback(() => {
    setActiveVideoUrl(null);
    document.body.style.overflow = "";
  }, []);

  return (
    <section className="bg-(--marketing-navy) py-10">
      <div className="mx-auto flex max-w-360 flex-col gap-10 px-6 py-10 md:px-25">
        <div className="flex flex-col items-center gap-10">
          <div className={sectionBadgeClass}>
            <Sparkles
              className="h-4 w-4 shrink-0 text-(--marketing-blue-700)"
              strokeWidth={1.8}
              aria-hidden
            />
            <span className={sectionBadgeLabelClass}>
              Testimony
            </span>
          </div>

          <div className="flex flex-col items-center gap-10">
            <h2 className="text-center text-5xl font-black uppercase leading-none tracking-widest text-white md:text-7xl md:leading-25">
              <span className="block">What Educators</span>
              <span className="block">&amp; Learners Say</span>
            </h2>

            <p className={darkSectionBodyClass}>
              Real feedback from educators, program leaders, and learners using
              MyThorne to support career readiness.
            </p>
          </div>
        </div>
      </div>

      <div
        id="testimonial-scroll"
        ref={scrollRef}
        className="flex w-full cursor-pointer gap-5 overflow-x-auto overflow-y-clip px-12 py-10 scrollbar-none [scrollbar-width:none] snap-x snap-mandatory"
      >
        {testimonials.map((t, i) => (
          <article
            key={i}
            data-testimony-card
            className="flex w-[466.667px] shrink-0 snap-center flex-col gap-5 rounded-2xl bg-(--marketing-navy-deep) p-6"
          >
            <div
              className={`relative h-53 overflow-hidden rounded-lg outline-none${t.videoUrl ? " cursor-pointer group focus-visible:ring-2 focus-visible:ring-white/50" : ""}`}
              {...(t.videoUrl
                ? {
                    onClick: () => openVideo(t.videoUrl!),
                    onKeyDown: (e: React.KeyboardEvent) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openVideo(t.videoUrl!);
                      }
                    },
                    role: "button",
                    tabIndex: 0,
                    "aria-label": `Play ${t.name} testimonial video`,
                  }
                : {})}
            >
              {t.thumbnailUrl ? (
                <Image
                  src={t.thumbnailUrl}
                  alt={t.artAlt}
                  fill
                  className="object-contain"
                />
              ) : (
                <div className="absolute inset-0 bg-linear-to-b from-[#2563eb] to-(--marketing-blue-900)" />
              )}
              <div className="absolute inset-0 bg-black/20" />
              <div className="absolute inset-0 flex items-center justify-center">
                <Image
                  src="/images/about/testimonials/icons/play-circle.svg"
                  alt=""
                  width={60}
                  height={60}
                  className={`h-[60px] w-[60px]${t.videoUrl ? " transition-transform group-hover:scale-110" : ""}`}
                  aria-hidden
                />
              </div>
            </div>

            <p className="text-base leading-6 text-white">
              &ldquo;{t.quote}&rdquo;
            </p>

            <div className="flex flex-col gap-1.25">
              <p className="text-xl font-bold leading-7 tracking-tight text-[#f6f6f7]">
                {t.name}
              </p>
              <p className="text-base leading-6 text-[#9ca3af]">{t.role}</p>
            </div>
          </article>
        ))}
      </div>

      <div className="flex justify-center gap-3 pb-6">
        <button
          onClick={() => scroll("left")}
          className="flex items-center justify-center rounded-lg border border-[#475569] bg-(--marketing-navy-deep) p-1.75 text-white transition-colors hover:bg-[#1e293b]"
          aria-label="Scroll left"
        >
          <ArrowRight className="h-6 w-6 rotate-180" />
        </button>
        <button
          onClick={() => scroll("right")}
          className="flex items-center justify-center rounded-lg border border-[#475569] bg-(--marketing-navy-deep) p-1.75 text-white transition-colors hover:bg-[#1e293b]"
          aria-label="Scroll right"
        >
          <ArrowRight className="h-6 w-6" />
        </button>
      </div>

      <div className="space-y-3 overflow-hidden px-12 pb-10">
        {tagRows.map((row, rowIndex) => (
          <TestimonyTagRow
            key={rowIndex}
            tags={row}
            reverse={rowIndex === 1}
            reducedMotion={Boolean(shouldReduceMotion)}
          />
        ))}
      </div>

      <style jsx global>{`
        @keyframes testimony-marquee-left {
          from {
            transform: translateX(0);
          }
          to {
            transform: translateX(-50%);
          }
        }

        @keyframes testimony-marquee-right {
          from {
            transform: translateX(-50%);
          }
          to {
            transform: translateX(0);
          }
        }
      `}</style>

      {/* Video modal */}
      <AnimatePresence>
        {activeVideoUrl && (
          <TestimonialVideoModal
            videoUrl={activeVideoUrl}
            onClose={closeVideo}
          />
        )}
      </AnimatePresence>
    </section>
  );
}

function TestimonialVideoModal({
  videoUrl,
  onClose,
}: {
  videoUrl: string;
  onClose: () => void;
}) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-6"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.95 }}
        transition={{ duration: 0.2 }}
        className="relative w-full max-w-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute -top-10 right-0 rounded-lg p-1 text-white transition-colors hover:text-gray-300"
          aria-label="Close video"
        >
          <X className="h-6 w-6" />
        </button>
        <div className="overflow-hidden rounded-xl bg-black">
          <div style={{ position: "relative", paddingTop: "177.78%" }}>
            <iframe
              src={videoUrl}
              loading="lazy"
              style={{
                border: "none",
                position: "absolute",
                top: 0,
                left: 0,
                height: "100%",
                width: "100%",
              }}
              allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

function TestimonyTagRow({
  tags,
  reverse,
  reducedMotion,
}: {
  tags: typeof testimonyTags;
  reverse: boolean;
  reducedMotion: boolean;
}) {
  const marqueeTags = Array.from({ length: 10 }, () => tags).flat();

  return (
    <div className="overflow-hidden">
      <div
        className="flex w-max items-center gap-3 will-change-transform hover:paused"
        style={{
          animation: reducedMotion
            ? undefined
            : `${reverse ? "testimony-marquee-right" : "testimony-marquee-left"} ${reverse ? 280 : 240}s linear infinite`,
        }}
      >
        {marqueeTags.map((tag, index) => (
          <div
            key={`${tag.label}-${index}`}
            className={`inline-flex items-center justify-center gap-2.5 rounded-full px-4 py-2 text-sm font-medium leading-5 text-[#0a0a0a] ${testimonyToneClasses[tag.tone]}`}
          >
            <Image
              src={tag.iconSrc}
              alt=""
              width={24}
              height={24}
              className="h-6 w-6"
              aria-hidden
            />
            <span>{tag.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function OurTeamSection() {
  return (
    <section className="relative bg-(--marketing-navy) py-10">
      <div className="pointer-events-none absolute inset-x-0 -top-30 flex justify-center opacity-72 z-0" aria-hidden>
        <div
          className="relative w-full h-90"
          style={{
            maskImage:
              "linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.9) 30%, rgba(0,0,0,0.3) 70%, transparent 100%)",
            WebkitMaskImage:
              "linear-gradient(to bottom, rgba(0,0,0,1) 0%, rgba(0,0,0,0.9) 30%, rgba(0,0,0,0.3) 70%, transparent 100%)",
          }}
        >
          <div
            className="absolute left-1/2 bottom-0 h-200 w-[200vw] -translate-x-1/2 transform-[perspective(1000px)] origin-bottom rotate-x-[-60deg]"
            style={{
              backgroundImage:
                "repeating-linear-gradient(to right, rgba(255,255,255,0.18) 0 1px, transparent 1px 20px), repeating-linear-gradient(to bottom, rgba(255,255,255,0.22) 0 1px, transparent 1px 40px)",
            }}
          />
        </div>
      </div>

      <div className="relative mx-auto flex max-w-360 flex-col items-center gap-12.5 px-6 pb-10 pt-10 md:px-25">
        <div className={sectionBadgeClass}>
          <Sparkles
            className="h-4 w-4 shrink-0 text-(--marketing-blue-700)"
            strokeWidth={1.8}
            aria-hidden
          />
          <span className={sectionBadgeLabelClass}>
            Our Team
          </span>
        </div>

        <h2 className={darkSectionHeadingClass}>
          MyThorneAI <span className="text-(--marketing-gold)">Team</span>
        </h2>

        <p className={darkSectionBodyClass}>
          MyThorneAI is built by a multidisciplinary team focused on education,
          workforce development, and technology innovation.
        </p>
      </div>

      <div className="relative mx-auto flex max-w-360 flex-col items-center gap-7 px-6 md:px-25">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4 }}
          className={`flex w-full max-w-185 flex-col items-center justify-between gap-6 p-7.5 lg:flex-row ${darkPanelClass}`}
        >
          <div className="flex w-full max-w-94.75 flex-col gap-6">
            <div>
              <p className="text-2xl font-medium leading-8 tracking-tight text-white">
                Jamil Thorne
              </p>
              <p className="text-sm leading-5 text-(--marketing-text-subtle)">
                Founder &amp; CEO
              </p>
            </div>
            <p className="text-base leading-6 text-white">
              Workforce development leader specializing in career readiness,
              transition services, and student outcomes.
            </p>
          </div>

          <div className="relative h-48 w-full shrink-0 overflow-hidden rounded-lg border-2 border-white bg-[#16213f] shadow-[0_18px_50px_rgba(0,0,0,0.22)] lg:h-59.5 lg:w-59">
            <Image
              src="/images/about/jamil-thorne.png"
              alt="Jamil Thorne — Founder & CEO"
              fill
              className="object-cover"
            />
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className={`relative w-full max-w-185 overflow-hidden p-7.5 ${darkPanelClass}`}
        >
          <div
            className="pointer-events-none absolute left-4.5 top-46.5 h-6.5 w-6.5 rounded-full opacity-55 blur-[1px]"
            aria-hidden
            style={{
              background:
                "radial-gradient(circle at center, rgba(117,146,244,0.95) 0%, rgba(117,146,244,0.08) 72%)",
            }}
          />
          <div
            className="pointer-events-none absolute right-6.5 top-7.5 h-9.5 w-9.5 rounded-full opacity-55 blur-[1px]"
            aria-hidden
            style={{
              background:
                "radial-gradient(circle at center, rgba(187,204,255,0.95) 0%, rgba(187,204,255,0.08) 72%)",
            }}
          />
          <div
            className="pointer-events-none absolute -right-8.5 -top-6 h-42.5 w-47.5 rounded-full opacity-20 blur-[54px]"
            aria-hidden
            style={{
              background:
                "radial-gradient(circle at center, rgba(51,93,211,0.7) 0%, rgba(51,93,211,0) 70%)",
            }}
          />

          <p className="mb-6 text-center text-2xl font-medium leading-8 tracking-tight text-white">
            Our Team Includes
          </p>
          <ul className="mx-auto w-full max-w-94.75 list-disc space-y-1.5 pl-6 text-left">
            {teamRoles.map((role) => (
              <li key={role} className="text-white">
                <span className="text-base leading-6">{role}</span>
              </li>
            ))}
          </ul>
        </motion.div>
      </div>
    </section>
  );
}

function FaqSection() {
  return (
    <PublicFaqSection
      items={sharedFaqItems}
      badge="Got Questions?"
      title={
        <>
          Frequently Asked{" "}
          <span className="text-(--marketing-gold)">Questions?</span>
        </>
      }
      classes={{ title: darkSectionHeadingClass }}
    />
  );
}

function CtaSection() {
  return (
    <section className="bg-(--marketing-cream) py-10">
      <div className="mx-auto max-w-360 px-12">
        <div className="flex flex-col items-center gap-10 rounded-2xl bg-linear-to-t from-(--marketing-blue-900) to-(--marketing-blue-700) px-6 py-16 md:px-25">
          <PillBadge variant="hero">Get Started</PillBadge>

          <h2 className="text-center text-4xl font-bold leading-[1.1] tracking-tight text-white md:text-5xl">
            Don&apos;t just learn for the future.
            <br />
            Practice for it.
          </h2>

          <p className="max-w-157 text-center text-lg leading-6.5 text-[#cbd5e1]">
            Master the skills that matter by engaging in real-world simulations
            designed to bridge the gap between learning and your dream career.
          </p>

          <Link href="/book-demo">
            <Button className="h-11 rounded-lg bg-(--marketing-cream) px-6 text-base font-normal text-(--dashboard-amber-dark) shadow-none hover:bg-(--marketing-cream)/90">
              Book a Demo Now
              <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          </Link>
        </div>
      </div>
    </section>
  );
}
