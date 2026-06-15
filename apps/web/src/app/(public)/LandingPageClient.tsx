"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Compass,
  FileText,
  GraduationCap,
  MessageCircle,
  Mic,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  Volume2,
  Wrench,
  Heart,
  Palette,
  Monitor,
  Building2,
  Car,
  Leaf,
  Music,
  Microscope,
  Scale,
  Cpu,
  Plane,
  Utensils,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { PillBadge } from "@/components/public/PillBadge";
import { journeySteps } from "@/components/public/journeySteps";

/* ────────────────────────────────────────────────
   DATA
   ──────────────────────────────────────────────── */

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

const careerTags = [
  { label: "Healthcare", icon: Heart, bg: "bg-(--marketing-blue-400)" },
  { label: "Hospitality", icon: Sparkles, bg: "bg-(--marketing-cream-deep)" },
  {
    label: "Creative Careers",
    icon: Palette,
    bg: "bg-(--marketing-cream-deep)",
  },
  { label: "Agriculture", icon: Leaf, bg: "bg-(--marketing-blue-200)" },
  { label: "Engineering", icon: Wrench, bg: "bg-(--marketing-gold-soft)" },
  {
    label: "Information Technology",
    icon: Monitor,
    bg: "bg-(--marketing-blue-400)",
  },
  { label: "Business", icon: Building2, bg: "bg-(--marketing-gold-soft)" },
  { label: "Public Service", icon: Car, bg: "bg-(--marketing-blue-200)" },
  {
    label: "Education",
    icon: GraduationCap,
    bg: "bg-(--marketing-cream-deep)",
  },
  {
    label: "Skilled Trades",
    icon: Briefcase,
    bg: "bg-(--marketing-gold-soft)",
  },
  { label: "Arts & Media", icon: Music, bg: "bg-(--marketing-cream-deep)" },
  { label: "Science", icon: Microscope, bg: "bg-(--marketing-blue-200)" },
  { label: "Law & Justice", icon: Scale, bg: "bg-(--marketing-gold-soft)" },
  { label: "Technology", icon: Cpu, bg: "bg-(--marketing-blue-400)" },
  { label: "Aviation", icon: Plane, bg: "bg-(--marketing-cream-deep)" },
  { label: "Culinary", icon: Utensils, bg: "bg-(--marketing-gold-soft)" },
];

const stats = [
  { value: "92", suffix: "%", label: "Improved Interview Confidence" },
  { value: "5,000", suffix: "+", label: "Guided Practice Sessions" },
  { value: "250", suffix: "+", label: "Job Simulations Available" },
];

const aiFeedbackItems = [
  {
    type: "success" as const,
    text: "You're doing a great job getting started. Your structure is very screen-reader friendly.",
  },
  {
    type: "info" as const,
    text: "Keep bullet points under 2 lines for better readability.",
  },
  {
    type: "info" as const,
    text: "Match resume bullet points to common interview answers.",
  },
];

const HERO_VIDEO_EMBED =
  "https://customer-cpmgysqr5t4mljti.cloudflarestream.com/e5d323f299102710a6ca07967806c069";

const HERO_VIDEO_POSTER =
  "https://customer-cpmgysqr5t4mljti.cloudflarestream.com/e5d323f299102710a6ca07967806c069/thumbnails/thumbnail.jpg?time=&height=600";

function getHeroVideoEmbedUrl({ muted }: { muted: boolean }) {
  const params = new URLSearchParams({
    autoplay: "true",
    muted: muted ? "true" : "false",
    poster: HERO_VIDEO_POSTER,
  });

  return `${HERO_VIDEO_EMBED}/iframe?${params.toString()}`;
}

type CloudflareStreamPlayer = {
  muted: boolean;
  volume: number;
  play: () => Promise<void>;
};

declare global {
  interface Window {
    Stream?: (iframe: HTMLIFrameElement) => CloudflareStreamPlayer;
    __thorneCloudflareStreamSdk?: Promise<void>;
  }
}

function loadCloudflareStreamSdk() {
  if (typeof window === "undefined") return Promise.resolve();
  if (window.Stream) return Promise.resolve();
  if (window.__thorneCloudflareStreamSdk) {
    return window.__thorneCloudflareStreamSdk;
  }

  window.__thorneCloudflareStreamSdk = new Promise<void>((resolve, reject) => {
    const existingScript = document.querySelector<HTMLScriptElement>(
      'script[data-cloudflare-stream-sdk="true"]',
    );

    if (existingScript) {
      existingScript.addEventListener("load", () => resolve(), { once: true });
      existingScript.addEventListener(
        "error",
        () => {
          delete window.__thorneCloudflareStreamSdk;
          reject(new Error("Failed to load Cloudflare Stream SDK"));
        },
        { once: true },
      );
      return;
    }

    const script = document.createElement("script");
    script.src = "https://embed.videodelivery.net/embed/sdk.latest.js";
    script.async = true;
    script.dataset.cloudflareStreamSdk = "true";
    script.onload = () => resolve();
    script.onerror = () => {
      delete window.__thorneCloudflareStreamSdk;
      reject(new Error("Failed to load Cloudflare Stream SDK"));
    };
    document.head.appendChild(script);
  });

  return window.__thorneCloudflareStreamSdk;
}

/* ────────────────────────────────────────────────
   ANIMATED COUNTER
   ──────────────────────────────────────────────── */

function AnimatedCounter({
  target,
  suffix,
  isInView,
}: {
  target: string;
  suffix: string;
  isInView: boolean;
}) {
  const numericTarget = parseInt(target.replace(/,/g, ""), 10);
  const [count, setCount] = useState(0);
  const hasAnimated = useRef(false);

  useEffect(() => {
    if (!isInView || hasAnimated.current) return;
    hasAnimated.current = true;

    const duration = 2000;
    const steps = 60;
    const increment = numericTarget / steps;
    let current = 0;
    const timer = setInterval(() => {
      current += increment;
      if (current >= numericTarget) {
        setCount(numericTarget);
        clearInterval(timer);
      } else {
        setCount(Math.floor(current));
      }
    }, duration / steps);
    return () => clearInterval(timer);
  }, [isInView, numericTarget]);

  const formatted =
    numericTarget >= 1000 ? count.toLocaleString() : count.toString();

  return (
    <span>
      {formatted}
      {suffix}
    </span>
  );
}

/* ────────────────────────────────────────────────
   ONBOARDING ROLLING COUNTER DATA
   ──────────────────────────────────────────────── */

type RollingItem = {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  highlight?: boolean;
};

const rollingItems: RollingItem[] = [
  { label: "learn skills", icon: BookOpen },
  { label: "explore careers", icon: Compass },
  { label: "practice interviews", icon: Mic },
  { label: "build confidence", icon: Star },
  { label: "gain experience", icon: TrendingUp },
  { label: "prepare for work", icon: CheckCircle2, highlight: true },
  { label: "train with AI", icon: Sparkles },
  { label: "discover strengths", icon: Target },
  { label: "plan your future", icon: Briefcase },
  { label: "get job ready", icon: BadgeCheck },
  { label: "Self advocacy", icon: MessageCircle },
  { label: "prepare for college", icon: GraduationCap },
];

/* ────────────────────────────────────────────────
   ONBOARDING OVERLAY (video → text → rolling → done)
   ──────────────────────────────────────────────── */

type OnboardingStep = "video" | "text" | "rolling" | "done";

type OnboardingFlowProps = {
  onComplete: () => void;
  startMuted: boolean;
};

function OnboardingFlow({ onComplete, startMuted }: OnboardingFlowProps) {
  const [step, setStep] = useState<OnboardingStep>("video");
  const [visibleCount, setVisibleCount] = useState(0);
  const [isMuted, setIsMuted] = useState(startMuted);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const playerRef = useRef<CloudflareStreamPlayer | null>(null);

  // Step transitions
  useEffect(() => {
    if (step === "video") {
      // Auto-advance after a fixed ~37s delay that approximates the video duration.
      // The "Continue" button can still skip ahead immediately.
      const timer = setTimeout(() => setStep("text"), 37000);
      return () => clearTimeout(timer);
    }
    if (step === "text") {
      const timer = setTimeout(() => setStep("rolling"), 2500);
      return () => clearTimeout(timer);
    }
  }, [step]);

  // Rolling items sequential reveal
  useEffect(() => {
    if (step !== "rolling") return;
    if (visibleCount >= rollingItems.length) {
      const timer = setTimeout(() => {
        setStep("done");
        onComplete();
      }, 1200);
      return () => clearTimeout(timer);
    }
    const timer = setInterval(() => {
      setVisibleCount((c) => c + 1);
    }, 200);
    return () => clearInterval(timer);
  }, [step, visibleCount, onComplete]);

  useEffect(() => {
    if (step !== "video") return;

    let cancelled = false;
    setIsMuted(startMuted);

    void loadCloudflareStreamSdk()
      .then(async () => {
        if (cancelled || !iframeRef.current || !window.Stream) return;

        const player = window.Stream(iframeRef.current);
        playerRef.current = player;
        player.volume = 1;
        player.muted = startMuted;

        try {
          await player.play();
        } catch {
          if (!startMuted) {
            player.muted = true;
            setIsMuted(true);
            await player.play().catch(() => undefined);
          }
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
      playerRef.current = null;
    };
  }, [startMuted, step]);

  const handleUnmute = useCallback(async () => {
    const player = playerRef.current;
    if (!player) return;

    try {
      player.muted = false;
      player.volume = 1;
      await player.play();
      setIsMuted(false);
    } catch {
      /* browser may still block — user can click the unmute button */
    }
  }, []);

  // Auto-unmute on first user interaction (click, scroll, keydown)
  useEffect(() => {
    if (!startMuted || step !== "video") return;

    const tryUnmute = () => {
      void handleUnmute();
      window.removeEventListener("click", tryUnmute);
      window.removeEventListener("scroll", tryUnmute, true);
      window.removeEventListener("keydown", tryUnmute);
    };

    window.addEventListener("click", tryUnmute, { once: true });
    window.addEventListener("scroll", tryUnmute, { capture: true, once: true });
    window.addEventListener("keydown", tryUnmute, { once: true });

    return () => {
      window.removeEventListener("click", tryUnmute);
      window.removeEventListener("scroll", tryUnmute, true);
      window.removeEventListener("keydown", tryUnmute);
    };
  }, [startMuted, step, handleUnmute]);

  return (
    <section className="relative -mt-24 overflow-hidden bg-(--marketing-navy-deep) pt-24">
      {/* Radial gradient */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 100.8% 41.4% at 50% 0%, rgba(51,93,211,0.28) 0%, transparent 72%)",
        }}
      />

      <div className="relative mx-auto flex max-w-360 flex-col items-center justify-center px-6 pt-30 pb-12 md:px-25">
        <AnimatePresence mode="wait">
          {/* Step 1: Video */}
          {step === "video" && (
            <motion.div
              key="video"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.97 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="flex w-full max-w-300 flex-col items-center"
            >
              <div className="relative aspect-video w-full overflow-hidden rounded-2xl border border-white/10 shadow-2xl">
                <iframe
                  ref={iframeRef}
                  src={getHeroVideoEmbedUrl({ muted: startMuted })}
                  loading="eager"
                  className="absolute inset-0 h-full w-full border-none"
                  allow="accelerometer; gyroscope; autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                  title="Introducing MyThorneAI — AI Career Readiness Platform"
                />
                {isMuted && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-center bg-linear-to-t from-black/60 via-black/25 to-transparent px-4 pb-4 pt-12">
                    <button
                      type="button"
                      onClick={() => void handleUnmute()}
                      className="pointer-events-auto inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/55 px-4 py-2 text-sm font-medium text-white backdrop-blur-sm transition-colors hover:bg-black/70"
                    >
                      <Volume2 className="h-4 w-4" />
                      Unmute video
                    </button>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => setStep("text")}
                className="mt-6 flex items-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-2.5 text-sm font-medium text-white/70 backdrop-blur-sm transition-colors hover:bg-white/10 hover:text-white"
              >
                Continue
                <ArrowRight className="h-4 w-4" />
              </button>
            </motion.div>
          )}

          {/* Step 2: Glowing text */}
          {step === "text" && (
            <motion.div
              key="text"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.5 }}
              className="flex min-h-[40vh] items-center justify-center"
            >
              <motion.h2
                initial={{ opacity: 0, y: 30 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
                className="text-center text-4xl font-bold leading-tight tracking-tight text-white sm:text-5xl md:text-7xl"
              >
                We&apos;re here to{" "}
                <span className="relative inline-block text-(--marketing-gold)">
                  <motion.span
                    className="absolute -inset-x-3 -inset-y-1 rounded-lg bg-(--marketing-gold)/20 blur-md"
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: [0, 1, 0.7, 1], scale: [0.8, 1.05, 1] }}
                    transition={{ duration: 1.8, ease: "easeInOut" }}
                  />
                  <motion.span
                    className="relative"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 0.3, duration: 0.6 }}
                  >
                    help you
                  </motion.span>
                </span>
              </motion.h2>
            </motion.div>
          )}

          {/* Step 3: Rolling items */}
          {step === "rolling" && (
            <motion.div
              key="rolling"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4 }}
              className="flex w-full max-w-sm flex-col items-center gap-2.5 py-10"
            >
              {rollingItems.map((item, i) => {
                const Icon = item.icon;
                const isVisible = i < visibleCount;
                const isSelected = isVisible;
                return (
                  <motion.div
                    key={item.label}
                    initial={{ opacity: 0, x: -24, scale: 0.95 }}
                    animate={
                      isVisible
                        ? { opacity: 1, x: 0, scale: 1 }
                        : { opacity: 0, x: -24, scale: 0.95 }
                    }
                    transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                    className={`flex w-full items-center gap-4 rounded-xl px-5 py-3.5 transition-colors duration-300 ${
                      isSelected
                        ? "bg-white/10 text-white shadow-[0_0_20px_rgba(212,161,29,0.15)]"
                        : "text-white/30"
                    }`}
                  >
                    <div
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors duration-300 ${
                        isSelected
                          ? "bg-(--marketing-gold)/20 text-(--marketing-gold)"
                          : "bg-white/5 text-white/30"
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <span
                      className={`text-base tracking-tight transition-all duration-300 ${
                        isSelected ? "font-semibold" : "font-normal"
                      }`}
                    >
                      {item.label}
                    </span>
                    {isSelected && (
                      <motion.div
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{
                          delay: 0.15,
                          type: "spring",
                          stiffness: 300,
                          damping: 20,
                        }}
                        className="ml-auto"
                      >
                        <CheckCircle2 className="h-5 w-5 text-(--marketing-gold)" />
                      </motion.div>
                    )}
                  </motion.div>
                );
              })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}

/* ────────────────────────────────────────────────
   MAIN COMPONENT
   ──────────────────────────────────────────────── */

export function LandingPageClient() {
  const [showOnboarding, setShowOnboarding] = useState(true);
  const [replayVideo, setReplayVideo] = useState(false);

  const handleReplay = () => {
    setReplayVideo(true);
    setShowOnboarding(true);
  };

  return (
    <main>
      {showOnboarding && (
        <OnboardingFlow
          key={replayVideo ? "replay" : "first"}
          startMuted={!replayVideo}
          onComplete={() => {
            setShowOnboarding(false);
            setReplayVideo(false);
          }}
        />
      )}
      <HeroWithDashboardSection onWatchVideo={handleReplay} />
      <FeaturesSection />
      <CareerPathwaysSection />
      <StatsBar />
      <AboutSection />
      <JourneySection />
    </main>
  );
}

/* ────────────────────────────────────────────────
   HERO WITH DASHBOARD SECTION
   ──────────────────────────────────────────────── */

type HeroWithDashboardSectionProps = {
  onWatchVideo: () => void;
};

function HeroWithDashboardSection({
  onWatchVideo,
}: HeroWithDashboardSectionProps) {
  return (
    <section className="relative -mt-24 overflow-hidden bg-(--marketing-navy-deep) pt-24">
      {/* Radial gradient overlay */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 100.8% 41.4% at 50% 0%, rgba(51,93,211,0.28) 0%, transparent 72%)",
        }}
      />

      <div className="relative mx-auto flex max-w-360 flex-col items-center gap-10 px-6 pb-12 pt-30 md:px-25">
        {/* Badge */}
        <PillBadge variant="hero">Now with AI-powered insights</PillBadge>

        {/* Heading */}
        <h1 className="text-center text-4xl font-bold leading-[1.05] tracking-tight text-white sm:text-5xl md:text-6xl lg:text-7xl">
          Build Real-World Skills
          <br />
          <span className="text-(--marketing-gold)">at Your Own Pace</span>
        </h1>

        {/* Paragraph */}
        <p className="max-w-157 text-center text-lg leading-6.5 text-(--color-gray-200)">
          Practice interviews, improve your resume, and build confidence with AI
          tools designed for real career readiness.
        </p>

        {/* CTA Buttons */}
        <div className="flex flex-col gap-4 sm:flex-row">
          <Link href="/book-demo">
            <Button className="h-12 rounded-lg bg-(--marketing-cream) px-7 text-base font-medium text-(--dashboard-amber-dark) shadow-none hover:bg-(--marketing-cream)/90">
              Start Practicing
              <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          </Link>
          <Button
            variant="outline"
            className="h-12 rounded-lg border-white/20 bg-transparent px-7 text-base font-medium text-white shadow-none hover:bg-white/10 hover:text-white"
            onClick={onWatchVideo}
          >
            Watch the Video
          </Button>
          <Link href="#features">
            <Button
              variant="outline"
              className="h-12 rounded-lg border-white/20 bg-transparent px-7 text-base font-medium text-white shadow-none hover:bg-white/10 hover:text-white"
            >
              See Features
            </Button>
          </Link>
        </div>

        {/* Dashboard mockup */}
        <div className="relative w-full max-w-300">
          <div className="overflow-hidden rounded-xl border border-white/10 shadow-2xl">
            <Image
              src="/images/dashboard.png"
              alt="MyThorneAI Dashboard"
              width={1200}
              height={675}
              className="w-full"
              priority
            />
          </div>
          {/* Glow effect under the mockup */}
          <div className="pointer-events-none absolute -bottom-10 left-1/2 -translate-x-1/2 h-40 w-3/4 rounded-full bg-(--marketing-blue-700)/20 blur-3xl" />
        </div>
      </div>
    </section>
  );
}

/* ────────────────────────────────────────────────
   FEATURES SECTION
   ──────────────────────────────────────────────── */

function FeaturesSection() {
  const [activeIdx, setActiveIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const expandedOverlay: Record<FeatureCard["tone"], string> = {
    "blue-overlay": "bg-[rgba(116,138,238,0.9)]",
    gold: "bg-[rgba(212,161,29,0.85)]",
    gray: "bg-[rgba(100,116,139,0.85)]",
    blue: "bg-[rgba(116,138,238,0.9)]",
    "gold-variant": "bg-[rgba(212,161,29,0.85)]",
  };

  const handleContainerMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const container = containerRef.current;
    if (!container) return;
    const cards = container.children;
    const containerRect = container.getBoundingClientRect();
    const mouseX = e.clientX - containerRect.left;

    // Find which card the mouse is over by accumulating widths
    let accWidth = 0;
    for (let i = 0; i < cards.length; i++) {
      const cardRect = cards[i].getBoundingClientRect();
      accWidth += cardRect.width;
      if (i < cards.length - 1) accWidth += 10; // gap
      if (mouseX <= accWidth) {
        if (activeIdx !== i) setActiveIdx(i);
        return;
      }
    }
  };

  return (
    <section
      id="features"
      className="scroll-mt-28 bg-(--marketing-cream) py-10"
    >
      {/* Header */}
      <div className="mx-auto flex max-w-360 flex-col items-center gap-10 px-4 py-10 sm:px-6 md:px-10 lg:px-25">
        <PillBadge variant="hero">Features</PillBadge>

        <h2 className="text-center text-4xl font-bold leading-[1.1] tracking-tight text-(--marketing-text) md:text-5xl">
          Practice That Builds{" "}
          <span className="text-(--marketing-gold)">Real Confidence</span>
        </h2>

        <p className="max-w-157 text-center text-lg leading-6.5 text-(--marketing-text-muted)">
          Structured AI tools designed for interviews, communication, and
          workplace readiness
        </p>
      </div>

      {/* Accordion cards — mouse tracking on container for smooth transitions */}
      <div
        ref={containerRef}
        onMouseMove={handleContainerMouseMove}
        onMouseLeave={() => setActiveIdx(0)}
        className="mx-auto flex max-w-360 items-start justify-center gap-2.5 px-12 py-10"
      >
        {featureCards.map((card, i) => {
          const isExpanded = activeIdx === i;

          return (
            <div
              key={card.title}
              className="relative flex h-111.25 shrink-0 flex-col justify-end overflow-hidden rounded-2xl border border-(--marketing-blue-50) transition-[flex] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
              style={{ flex: isExpanded ? "4 1 417px" : "0.5 1 100px" }}
            >
              {/* Background image — always visible */}
              <Image
                src={card.imageSrc}
                alt={card.title}
                fill
                className="absolute inset-0 object-cover"
              />

              {/* Light overlay when collapsed, color overlay when expanded */}
              <div
                className={`absolute inset-0 rounded-2xl transition-colors duration-500 ${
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
              <div className="relative z-10 flex flex-col gap-2 p-6">
                <div className="flex items-center justify-between">
                  <h3
                    className={`whitespace-nowrap font-medium tracking-tight text-white transition-all duration-500 ${
                      isExpanded ? "text-2xl leading-8" : "text-sm leading-5"
                    }`}
                    style={{
                      writingMode: isExpanded ? "horizontal-tb" : "vertical-rl",
                      textOrientation: "mixed",
                    }}
                  >
                    {card.title}
                  </h3>
                  {card.comingSoon && (
                    <span
                      className={`shrink-0 rounded-full bg-white/20 px-3 py-1 text-xs font-semibold tracking-wide text-white uppercase transition-opacity duration-300 ${
                        isExpanded ? "opacity-100" : "opacity-0"
                      }`}
                    >
                      Soon
                    </span>
                  )}
                </div>
                <p
                  className={`text-sm font-normal leading-5 text-white transition-all duration-500 ${
                    isExpanded
                      ? "max-h-15 opacity-100"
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
                  <div className="flex h-11 w-17.5 items-center justify-center rounded-lg bg-white/20">
                    <ArrowRight className="-rotate-34 h-5 w-5 text-white" />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ────────────────────────────────────────────────
   CAREER PATHWAYS SECTION
   ──────────────────────────────────────────────── */

const TAG_SCATTER_MULTIPLIER = 1.18;

/* Scatter offsets from line position (px) — derived from Figma hover state vs default line */
const tagScatterOffsets: ReadonlyArray<{ x: number; y: number }> = [
  { x: -351, y: -197 }, // Healthcare
  { x: -162, y: -215 }, // Hospitality
  { x: 441, y: -177 }, // Creative Careers
  { x: -120, y: -140 }, // Agriculture
  { x: -571, y: 64 }, // Engineering
  { x: 284, y: -207 }, // Information Technology
  { x: 395, y: 55 }, // Business
  { x: -422, y: 169 }, // Public Service
  { x: -379, y: 189 }, // Education
  { x: 63, y: 184 }, // Skilled Trades
  { x: 480, y: -120 }, // Arts & Media
  { x: -260, y: -280 }, // Science
  { x: 180, y: 220 }, // Law & Justice
  { x: -500, y: -50 }, // Technology
  { x: 350, y: 130 }, // Aviation
  { x: -180, y: 260 }, // Culinary
].map(({ x, y }) => ({
  x: Math.round(x * TAG_SCATTER_MULTIPLIER),
  y: Math.round(y * TAG_SCATTER_MULTIPLIER),
}));

function CareerPathwaysSection() {
  return (
    <section className="relative overflow-hidden bg-(--marketing-navy-deep)">
      {/* Radial gradient */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(ellipse 100.8% 43.02% at 50% 0%, rgba(51,93,211,0.28) 0%, transparent 72%)",
        }}
      />

      <div className="relative flex flex-col items-center gap-5 px-4 py-10 sm:px-6 md:px-10 lg:px-25">
        <p className="text-center text-4xl font-black leading-tight tracking-widest text-white uppercase md:text-7xl lg:text-[120px]">
          Career Pathways
        </p>
        <p className="text-center text-4xl font-black leading-tight tracking-widest text-white uppercase md:text-7xl lg:text-[120px]">
          Start Here
        </p>

        {/* Desktop: scattered entrance with stable pill slots */}
        <div className="mt-8 hidden lg:flex lg:flex-wrap lg:justify-center lg:gap-0">
          {careerTags.map((tag, i) => {
            const Icon = tag.icon;
            const scatter = tagScatterOffsets[i];
            return (
              <div
                key={tag.label}
                className="relative flex lg:-ml-10 first:lg:ml-0"
              >
                <div
                  className={`flex items-center gap-2.5 rounded-full px-4 py-2 ${tag.bg}`}
                >
                  <Icon className="h-5 w-5 text-[#0a0a0a]" />
                  <span className="whitespace-nowrap text-sm font-medium leading-5 text-[#0a0a0a]">
                    {tag.label}
                  </span>
                </div>
                <motion.div
                  aria-hidden="true"
                  initial={{ x: scatter.x, y: scatter.y, opacity: 1 }}
                  whileInView={{ x: 0, y: 0, opacity: 0 }}
                  viewport={{ once: false, amount: 0.3 }}
                  transition={{
                    duration: 0.8,
                    delay: i * 0.06,
                    ease: [0.25, 0.46, 0.45, 0.94],
                  }}
                  className={`pointer-events-none absolute inset-0 flex items-center gap-2.5 rounded-full px-4 py-2 ${tag.bg}`}
                >
                  <Icon className="h-5 w-5 text-[#0a0a0a]" />
                  <span className="whitespace-nowrap text-sm font-medium leading-5 text-[#0a0a0a]">
                    {tag.label}
                  </span>
                </motion.div>
              </div>
            );
          })}
        </div>

        {/* Mobile/Tablet: grid layout */}
        <div className="mt-8 grid w-full max-w-275 grid-cols-1 justify-items-center gap-3 sm:grid-cols-2 lg:hidden">
          {careerTags.map((tag, i) => {
            const Icon = tag.icon;
            return (
              <motion.div
                key={tag.label}
                initial={{ opacity: 0, scale: 0.8 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.06, duration: 0.3 }}
                className={`flex items-center gap-2.5 rounded-full px-4 py-2 ${tag.bg}`}
              >
                <Icon className="h-5 w-5 text-[#0a0a0a]" />
                <span className="whitespace-nowrap text-sm font-medium leading-5 text-[#0a0a0a]">
                  {tag.label}
                </span>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

/* ────────────────────────────────────────────────
   STATS BAR
   ──────────────────────────────────────────────── */

function StatsBar() {
  const ref = useRef<HTMLDivElement>(null);
  const [isInView, setIsInView] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) setIsInView(true);
      },
      { threshold: 0.3 },
    );
    if (ref.current) observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  return (
    <section ref={ref} className="bg-(--marketing-navy-deep)">
      <div className="relative mx-auto grid max-w-360 grid-cols-1 items-center justify-center gap-0 px-6 py-2.5 sm:grid-cols-3 sm:px-10 md:px-16 lg:px-25">
        {stats.map((stat, i) => (
          <div
            key={stat.label}
            className={`flex flex-col items-center gap-5 px-6 py-8 text-center ${
              i === 1
                ? "border-y border-[rgba(245,247,250,0.15)] sm:border-x sm:border-y-0"
                : ""
            }`}
          >
            <p className="text-5xl font-bold leading-15 tracking-tight text-white md:text-5xl">
              <AnimatedCounter
                target={stat.value}
                suffix={stat.suffix}
                isInView={isInView}
              />
            </p>
            <p className="max-w-50 text-lg leading-6.5 text-(--color-gray-200)">
              {stat.label}
            </p>
          </div>
        ))}

        {/* Decorative ellipse */}
        <div className="pointer-events-none absolute -left-10 top-1/2 h-34.5 w-34.5 -translate-y-1/2 rounded-full bg-linear-to-br from-(--marketing-blue-700) to-transparent blur-2xl opacity-30"></div>
      </div>
    </section>
  );
}

/* ────────────────────────────────────────────────
   ABOUT SECTION
   ──────────────────────────────────────────────── */

function AboutSection() {
  return (
    <section id="about" className="scroll-mt-28 bg-(--marketing-cream)">
      <div className="mx-auto flex max-w-360 flex-col items-stretch gap-10 px-6 py-12 md:gap-12 md:px-10 md:py-16 lg:flex-row lg:items-start lg:gap-16 lg:px-25 lg:py-20 xl:gap-15">
        <div className="flex min-w-0 flex-1 flex-col gap-6 md:gap-8">
          <PillBadge>About MyThorneAI</PillBadge>

          <h2 className="max-w-160 text-4xl font-bold leading-[1.1] tracking-tight text-(--marketing-text) md:text-5xl">
            Built for Real Learners.
            <br />
            <span className="text-(--marketing-gold)">
              Engineered for Workforce Readiness.
            </span>
          </h2>

          <div className="max-w-157 space-y-5 text-lg leading-6.5 text-(--marketing-text-muted)">
            <p>
              MyThorneAI combines real-world transition expertise with
              structured AI training to help students build confidence,
              communication skills, and measurable job readiness all within a
              calm, supportive environment designed for growth.
            </p>
            <p>
              Developed by transition professionals serving students across
              multiple states.
            </p>
          </div>
        </div>

        <div className="flex w-full max-w-117.5 shrink-0 items-center justify-center self-center rounded-xl bg-(--marketing-cream-deep) p-5 sm:p-6 lg:self-start lg:p-8">
          <div className="flex w-full max-w-105.5 flex-col gap-5 rounded-xl border border-white bg-(--marketing-surface) p-5 sm:gap-5.25 sm:p-6">
            {/* Header */}
            <div className="flex flex-col gap-2">
              <h3 className="text-xl font-semibold tracking-tight text-(--marketing-navy-deep)">
                AI Coach Feedback
              </h3>
              <p className="text-base leading-6 text-(--marketing-text-muted)">
                AI-guided suggestions to help your resume look more professional
              </p>
            </div>

            {/* Divider */}
            <div className="h-px bg-[#e2e8f0]" />

            {/* Feedback items */}
            <div className="flex flex-col gap-2">
              {aiFeedbackItems.map((item, i) => (
                <div key={i}>
                  <div className="flex items-start gap-2.5">
                    {item.type === "success" ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#49a259]" />
                    ) : (
                      <FileText className="mt-0.5 h-5 w-5 shrink-0 text-[#2d50bf]" />
                    )}
                    <p className="text-base leading-6 text-[#334155]">
                      {item.text}
                    </p>
                  </div>
                  {i < aiFeedbackItems.length - 1 && (
                    <div className="my-2 h-px bg-[#e2e8f0]" />
                  )}
                </div>
              ))}
            </div>

            {/* Divider */}
            <div className="h-px bg-[#e2e8f0]" />

            {/* CTA */}
            <Link href="/features/cv-analysis">
              <Button className="h-10 w-full rounded-lg bg-linear-to-t from-(--marketing-blue-900) to-(--marketing-blue-700) text-sm font-medium text-white shadow-none hover:from-(--marketing-blue-900) hover:to-(--marketing-blue-700)">
                <Sparkles className="mr-2 h-4 w-4" />
                Apply Changes with AI
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ────────────────────────────────────────────────
   YOUR JOURNEY SECTION
   ──────────────────────────────────────────────── */

function JourneySection() {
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
      {/* Header */}
      <div className="relative bg-(--marketing-navy-deep)">
        <div
          className="pointer-events-none absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 100.8% 30.54% at 50% 0%, rgba(51,93,211,0.28) 0%, transparent 72%)",
          }}
        />
        <div className="relative mx-auto flex max-w-360 flex-col items-center gap-10 px-4 py-10 sm:px-6 md:px-10 lg:px-25">
          <PillBadge variant="hero">Your Journey</PillBadge>

          <h2 className="text-center text-4xl font-bold leading-[1.1] tracking-tight text-white md:text-5xl">
            Confidence Built Step by Step.
            <br />
            Workforce Readiness Achieved{" "}
            <span className="text-(--marketing-gold)">with Purpose.</span>
          </h2>

          <p className="max-w-157 text-center text-lg leading-6.5 text-(--color-gray-200)">
            Five connected stages designed to turn guided practice into
            measurable outcomes.
          </p>
        </div>
      </div>

      {/* Scroll-driven sticky step panel */}
      <div
        className="relative bg-(--marketing-cream)"
        style={{ height: `${totalSteps * 100}vh` }}
      >
        {/* Invisible trigger blocks */}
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

        {/* Sticky visible panel */}
        <div className="sticky top-0 flex h-screen flex-col justify-center">
          <div className="mx-auto w-full max-w-6xl px-5 md:px-8 lg:px-10">
            <div className="grid w-full items-center gap-10 lg:grid-cols-[0.85fr_1.15fr]">
              <div className="relative min-h-48 md:min-h-64">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={active.step}
                    initial={{ opacity: 0, y: 40 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -30 }}
                    transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-4"
                  >
                    {/* Step badge */}
                    <div className="flex items-center gap-3">
                      <div className="inline-flex h-11 w-11 items-center justify-center rounded-full bg-(--marketing-cream-deep) text-(--dashboard-amber-dark)">
                        <StepIcon className="h-5 w-5" />
                      </div>
                      <span className="text-sm font-semibold tracking-widest text-(--dashboard-amber-dark) uppercase">
                        Step {active.step}
                      </span>
                    </div>

                    <p className="text-sm font-medium text-(--dashboard-amber-dark)">
                      {active.subtitle}
                    </p>

                    <h3 className="text-2xl font-semibold leading-[1.15] tracking-tight text-(--marketing-navy-deep) sm:text-3xl md:text-3xl lg:text-4xl">
                      {active.title}
                    </h3>
                    <p className="max-w-md text-base leading-[1.55] text-[#475569] md:text-lg">
                      {active.description}
                    </p>
                    <div className="pt-1">
                      <Link href={active.href}>
                        <Button className="h-11 rounded-lg bg-linear-to-t from-(--marketing-blue-900) to-(--marketing-blue-700) px-7 text-base font-medium text-white shadow-none hover:from-(--marketing-blue-900) hover:to-(--marketing-blue-700)">
                          Try It Now
                          <ArrowRight className="ml-1 h-4 w-4" />
                        </Button>
                      </Link>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="relative">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={`card-${active.step}`}
                    initial={{ opacity: 0, y: 30, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -20, scale: 0.97 }}
                    transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                    className="rounded-2xl bg-(--marketing-cream-deep) px-5 py-6 md:px-7 md:py-8"
                  >
                    {/* Score card */}
                    <div className="rounded-2xl border border-white bg-(--marketing-surface) p-5 md:p-6">
                      <div className="flex items-start gap-4">
                        <div className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-(--marketing-blue-50) text-(--marketing-blue-700)">
                          <StepIcon className="h-5 w-5" />
                        </div>
                        <div className="space-y-1">
                          <h4 className="text-lg font-semibold text-(--marketing-navy-deep) md:text-xl">
                            {active.title}
                          </h4>
                          <div className="flex flex-wrap items-baseline gap-1.5">
                            <span className="text-4xl font-semibold leading-none text-(--marketing-blue-700)">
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

                      {/* AI feedback */}
                      <div className="mt-5 rounded-xl bg-[#f8f9fd] p-4">
                        <p className="text-lg font-semibold text-(--marketing-navy-deep)">
                          AI Coach Feedback
                        </p>
                        <ul className="mt-3 space-y-2.5">
                          <li className="flex items-center gap-2.5 text-sm text-[#334155]">
                            <CheckCircle2 className="h-5 w-5 shrink-0 text-[#49a259]" />
                            <span>{active.feedback[0]}</span>
                          </li>
                          <li className="flex items-center gap-2.5 text-sm text-[#334155]">
                            <AlertCircle className="h-5 w-5 shrink-0 text-(--marketing-blue-700)" />
                            <span>{active.feedback[1]}</span>
                          </li>
                        </ul>
                      </div>

                      {/* Visualisation strip */}
                      <motion.div
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ delay: 0.12, duration: 0.25 }}
                        className="mt-4 flex items-center gap-3 rounded-xl border border-[#e4e7f3] bg-[#f5f6fb] px-4 py-3"
                      >
                        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-(--marketing-blue-700)/10">
                          <TrendingUp className="h-4 w-4 text-(--marketing-blue-700)" />
                        </div>
                        <div className="flex flex-1 items-center justify-between gap-3 overflow-x-auto">
                          {active.visualMetrics.map((m) => (
                            <div key={m.label} className="min-w-0 text-center">
                              <p className="text-[11px] font-medium uppercase tracking-wide text-[#6b7a99]">
                                {m.label}
                              </p>
                              <p className="text-sm font-semibold text-(--marketing-navy-deep)">
                                {m.value}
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

                {/* Vertical progress rail */}
                <div className="absolute -right-12 top-1/2 hidden -translate-y-1/2 lg:flex">
                  <div className="flex h-80 flex-col items-center justify-between">
                    <span className="text-3xl font-medium leading-none text-(--marketing-navy-deep)">
                      {firstStep.step}
                    </span>
                    <div className="relative my-3 h-56 w-1.5 rounded-full bg-(--color-gray-300)">
                      <motion.div
                        className="absolute inset-x-0 top-0 rounded-full bg-(--marketing-blue-700)"
                        animate={{ height: progressPct }}
                        transition={{
                          duration: 0.225,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                      />
                      {journeySteps.map((s, i) => (
                        <div
                          key={s.step}
                          className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2"
                          style={{ top: `${(i / (totalSteps - 1)) * 100}%` }}
                        >
                          <div
                            className={`h-3.5 w-3.5 rounded-full border-2 border-(--marketing-blue-700) transition-colors duration-300 ${
                              activeStep >= i
                                ? "bg-(--marketing-blue-700)"
                                : "bg-white"
                            }`}
                          />
                        </div>
                      ))}
                    </div>
                    <span className="text-3xl font-medium leading-none text-(--marketing-navy-deep)">
                      {lastStep.step}
                    </span>
                  </div>
                </div>

                {/* Mobile dots */}
                <div className="mt-5 flex items-center justify-center gap-2 lg:hidden">
                  {journeySteps.map((s, i) => (
                    <div
                      key={s.step}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        activeStep === i
                          ? "w-7 bg-(--marketing-blue-700)"
                          : "w-2 bg-(--color-gray-300)"
                      }`}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* CTA card */}
      <div className="bg-(--marketing-cream) py-10">
        <div className="mx-auto max-w-360 px-12">
          <div className="flex flex-col items-center gap-10 rounded-2xl bg-linear-to-t from-(--marketing-blue-900) to-(--marketing-blue-700) px-4 py-10 sm:px-6 md:px-10 lg:px-25">
            <PillBadge variant="hero">Get Started</PillBadge>

            <h2 className="text-center text-4xl font-bold leading-[1.1] tracking-tight text-white md:text-5xl">
              Let&apos;s build your career
              <br />
              confidence together
            </h2>

            <p className="max-w-157 text-center text-lg leading-6.5 text-[#cbd5e1]">
              Book a free consultation, explore the platform, or just say hello.
              We&apos;re here to help you take the next step.
            </p>

            <Link href="/book-demo">
              <Button className="h-11 rounded-lg bg-(--marketing-cream) px-6 text-base font-normal text-(--dashboard-amber-dark) shadow-none hover:bg-(--marketing-cream)/90">
                Try MyThorneAI Now
                <ArrowRight className="ml-1 h-4 w-4" />
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
