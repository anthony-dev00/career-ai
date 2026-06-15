"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  LayoutDashboard,
  Mail,
  Mic,
  ShieldCheck,
  Sparkles,
  UserRoundPlus,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const inviteSteps: Array<{
  icon: LucideIcon;
  text: string;
  highlighted?: boolean;
}> = [
  {
    icon: UserRoundPlus,
    text: "Get invited by your educator, coach, or program admin",
    highlighted: true,
  },
  {
    icon: BadgeCheck,
    text: "Activate your secure access link in just a few clicks",
  },
  {
    icon: Mic,
    text: "Start your AI Interview and Speech Coach practice right away",
    highlighted: true,
  },
  {
    icon: LayoutDashboard,
    text: "Track your readiness dashboard and progress over time",
  },
];

const checklist = [
  "Use the invite email sent by your organisation administrator",
  "If your link expired, ask them to resend it from the admin dashboard",
  "Need access for your team? Request a demo and we’ll help you get set up",
];

export default function SignUpClient() {
  return (
    <main className="relative -mt-[96px] min-h-screen overflow-hidden bg-blue-950 pb-20 pt-[216px] text-white sm:pt-[240px]">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[760px] sm:h-[700px]"
        style={{
          background:
            "radial-gradient(ellipse 100.8% 41.4% at 50% 0%, rgba(30,64,175,0.5) 0%, rgba(30,64,175,0) 70%)",
        }}
      />

      <div className="relative mx-auto grid w-full max-w-[1240px] gap-10 px-6 lg:grid-cols-[minmax(0,587px)_minmax(0,480px)] lg:items-center lg:gap-[60px] xl:px-0">
        <section className="hidden lg:flex lg:flex-col lg:pt-4">
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-blue-100 bg-white px-4 py-2 shadow-sm">
            <Sparkles className="h-4 w-4 text-amber-400" strokeWidth={2.2} />
            <span className="bg-gradient-to-t from-blue-700 to-blue-900 bg-clip-text text-sm font-medium text-transparent">
              Invite-Only Access
            </span>
          </div>

          <div className="mt-10 space-y-5">
            <h1 className="text-balance text-[42px] font-bold leading-[1.05] tracking-[-0.02em] text-white sm:text-[48px] md:text-[56px]">
              <span className="block">Your Career Journey</span>
              <span className="block text-amber-400">Starts with the Right Invite</span>
            </h1>
            <p className="max-w-[540px] text-[18px] leading-[26px] text-slate-200">
              MyThorneAI is rolled out through schools, programs, and support
              teams so every learner starts with the right setup, expectations,
              and coaching path.
            </p>
          </div>

          <div className="mt-10 space-y-4">
            {inviteSteps.map((step) => (
              <div
                key={step.text}
                className="flex items-center gap-3 rounded-xl bg-white/6 px-4 py-3 ring-1 ring-white/6 backdrop-blur-sm"
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    step.highlighted
                      ? "bg-amber-400/20 text-amber-200"
                      : "bg-white/8 text-white"
                  }`}
                >
                  <step.icon className="h-5 w-5" strokeWidth={2.1} />
                </div>
                <p className="text-sm font-medium text-white">{step.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="w-full">
          <div className="rounded-[20px] border border-blue-100 bg-amber-50 px-6 py-8 text-slate-900 shadow-[0_12px_40px_rgba(13,27,75,0.07)] sm:px-8 sm:py-10">
            <div className="flex items-center justify-center gap-3">
              <Image
                src="/images/logo.png"
                alt="MyThorneAI"
                width={40}
                height={40}
                className="rounded-full"
                priority
              />
              <div className="flex flex-col">
                <span className="text-[18px] font-bold leading-tight text-blue-800">
                  MyThorneAI
                </span>
                <span className="text-[11px] text-amber-700">
                  Career Readiness for Students in Transition
                </span>
              </div>
            </div>

            <div className="mt-8 space-y-3">
              <h2 className="text-[28px] font-bold leading-9 tracking-[-0.02em] text-slate-900">
                Invite-only signup
              </h2>
              <p className="text-[15px] leading-6 text-slate-600">
                Accounts are created by your organisation administrator. Use
                the invite link from your email to finish setup securely and
                land directly in your learner dashboard.
              </p>
            </div>

            <div className="mt-6 rounded-2xl border border-amber-200/70 bg-white/70 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <ShieldCheck className="h-4 w-4 text-amber-500" />
                Before you continue
              </div>
              <div className="mt-4 space-y-3">
                {checklist.map((item) => (
                  <div key={item} className="flex items-start gap-3">
                    <div className="mt-1 h-2.5 w-2.5 shrink-0 rounded-full bg-amber-400" />
                    <p className="text-sm leading-5 text-slate-600">{item}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-6 space-y-3">
              <Button
                asChild
                className="h-12 w-full rounded-full border border-blue-100 bg-white text-[15px] font-medium text-slate-700 shadow-none transition hover:bg-slate-50"
              >
                <Link href="/book-demo">
                  <Mail className="mr-2 h-4 w-4 text-blue-700" />
                  Request a demo
                </Link>
              </Button>

              <Button
                asChild
                className="h-12 w-full rounded-xl border-2 border-amber-400 bg-gradient-to-t from-blue-900 to-blue-700 text-[15px] font-medium text-slate-50 shadow-none transition hover:opacity-95"
              >
                <Link href="/auth/signin">
                  Sign in
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Link>
              </Button>
            </div>

            <div className="mt-6 border-t border-slate-200/80 pt-5 text-center">
              <p className="text-sm text-slate-500">
                Already activated your account?{" "}
                <Link
                  href="/auth/signin"
                  className="font-semibold text-amber-600 transition hover:text-amber-700"
                >
                  Sign in
                </Link>
              </p>
              <p className="mt-3 text-xs leading-[18px] text-slate-400">
                If your invite link expired, contact your admin to resend it or
                book a demo so our team can help your program get onboarded.
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
