"use client";

import { useEffect, useState, type FormEvent } from "react";
import { motion } from "motion/react";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ClipboardList,
  HelpCircle,
  LayoutDashboard,
  Loader2,
  Mic2,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/components/ui/button";

const timeSlots = [
  "9:00 AM",
  "10:00 AM",
  "11:00 AM",
  "1:00 PM",
  "2:00 PM",
  "3:00 PM",
];

const highlights: Array<{
  icon: LucideIcon;
  title: string;
  description: string;
  emphasized?: boolean;
}> = [
  {
    icon: Mic2,
    title: "Live Feature Walkthrough",
    description:
      "See AI Interview, CV Builder, Speech Coach, and Work Simulation in action.",
    emphasized: true,
  },
  {
    icon: LayoutDashboard,
    title: "Personalised Demo for Your Context",
    description:
      "We tailor the demo to your role — whether you're an educator, program lead, or student.",
  },
  {
    icon: HelpCircle,
    title: "Q&A with the Team",
    description:
      "Ask anything — pricing, integrations, onboarding, or how to get your program set up.",
    emphasized: true,
  },
  {
    icon: ClipboardList,
    title: "Next Steps & Free Trial",
    description:
      "Walk away with a clear plan and free access to start practicing immediately.",
  },
];

const avatarChips = [
  { emoji: "👩🏽", className: "bg-sky-900/60" },
  { emoji: "👨🏾", className: "bg-blue-950/70" },
  { emoji: "👩🏻", className: "bg-violet-950/60" },
  { emoji: "👨🏽‍🏫", className: "bg-emerald-950/60" },
];

const inputClassName =
  "h-12 w-full rounded-xl border border-slate-200 bg-white px-4 text-[15px] text-slate-900 shadow-none outline-none transition placeholder:text-slate-400 focus:border-blue-700 focus:ring-4 focus:ring-blue-700/10 disabled:cursor-not-allowed disabled:opacity-60";

export function BookDemoPageClient() {
  const [formState, setFormState] = useState<"idle" | "loading" | "sent">(
    "idle",
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("");
  const [organization, setOrganization] = useState("");
  const [subject, setSubject] = useState("");
  const [preferredTime, setPreferredTime] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (formState !== "sent") {
      return undefined;
    }

    const timeout = window.setTimeout(() => {
      setFormState("idle");
    }, 2400);

    return () => window.clearTimeout(timeout);
  }, [formState]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!name.trim() || !email.trim() || !role || !organization.trim()) {
      toast.error("Please fill in all required fields.");
      return;
    }

    setFormState("loading");

    try {
      const response = await fetch("/api/contact-us/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          subject: subject || "Demo Request",
          message: `Demo Request\nRole: ${role || "N/A"}\nOrganization: ${organization}\nPreferred Time: ${
            preferredTime || "Any"
          }\nNotes: ${notes}`,
        }),
      });

      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        throw new Error(data.error || "Something went wrong");
      }

      setFormState("sent");
      setName("");
      setEmail("");
      setRole("");
      setOrganization("");
      setSubject("");
      setPreferredTime("");
      setNotes("");
      toast.success("Demo request sent! We'll be in touch soon.");
    } catch (error) {
      setFormState("idle");
      toast.error(
        error instanceof Error ? error.message : "Failed to send request",
      );
    }
  }

  return (
    <main className="relative -mt-[96px] overflow-hidden bg-blue-950 pb-20 pt-[216px] text-white sm:pt-[240px]">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[760px] sm:h-[700px]"
        style={{
          background:
            "radial-gradient(ellipse 100.8% 41.4% at 50% 0%, rgba(30,64,175,0.5) 0%, rgba(30,64,175,0) 70%)",
        }}
      />

      <div className="relative mx-auto grid w-full max-w-[1240px] gap-10 px-6 lg:grid-cols-[minmax(0,587px)_minmax(0,593px)] lg:items-start lg:gap-[60px] xl:px-0">
        <motion.section
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="flex flex-col gap-10 lg:pt-4"
        >
          <div className="inline-flex w-fit items-center gap-2 rounded-full border border-blue-100 bg-white px-4 py-2 shadow-sm">
            <Sparkles className="h-4 w-4 text-amber-400" strokeWidth={2.2} />
            <span className="bg-gradient-to-t from-blue-700 to-blue-900 bg-clip-text text-sm font-medium text-transparent">
              Book a Demo
            </span>
          </div>

          <div className="space-y-5">
            <h1 className="text-balance text-[42px] font-bold leading-[1.05] tracking-[-0.02em] text-white sm:text-[48px] md:text-[56px]">
              <span className="block">See MyThorneAI</span>
              <span className="block text-amber-400">In Action</span>
            </h1>
            <p className="max-w-[540px] text-[18px] leading-[26px] text-slate-200">
              Schedule a free 30-minute walkthrough with our team. We&apos;ll
              show you exactly how MyThorneAI works and answer every question
              you have.
            </p>
          </div>

          <div className="space-y-4">
            {highlights.map((item, index) => (
              <motion.div
                key={item.title}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.08 * (index + 1) }}
                className="flex items-center gap-3 rounded-xl bg-white/6 px-4 py-3 ring-1 ring-white/6 backdrop-blur-sm"
              >
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                    item.emphasized
                      ? "bg-amber-400/20 text-amber-200"
                      : "bg-white/8 text-white"
                  }`}
                >
                  <item.icon className="h-5 w-5" strokeWidth={2.2} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white">{item.title}</p>
                  <p className="mt-0.5 text-xs leading-[18px] text-slate-400 sm:text-[13px]">
                    {item.description}
                  </p>
                </div>
              </motion.div>
            ))}
          </div>

          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.2 }}
            className="flex flex-col gap-4 border-t border-white/10 pt-8 sm:flex-row sm:items-center"
          >
            <div className="flex -space-x-2">
              {avatarChips.map((avatar) => (
                <div
                  key={avatar.emoji}
                  className={`flex h-9 w-9 items-center justify-center rounded-full border-2 border-blue-950 text-base ${avatar.className}`}
                >
                  {avatar.emoji}
                </div>
              ))}
            </div>
            <p className="text-sm leading-[18px] text-slate-400">
              Trusted by <span className="font-bold text-amber-400">500+</span>{" "}
              educators & learners across multiple states.
            </p>
          </motion.div>
        </motion.section>

        <motion.section
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.18 }}
          className="w-full"
        >
          <div className="rounded-[20px] border border-blue-100 bg-amber-50 p-6 text-slate-900 shadow-[0_12px_40px_rgba(13,27,75,0.07)] sm:p-8">
            <div className="mb-5 space-y-2">
              <h2 className="text-[24px] font-bold leading-8 tracking-[-0.02em] text-slate-900">
                Schedule Your Demo
              </h2>
              <p className="text-sm leading-5 text-slate-400">
                Takes less than 2 minutes. No commitment required.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor="book-demo-name"
                    className="text-sm font-medium text-slate-900"
                  >
                    Your Name
                  </label>
                  <input
                    id="book-demo-name"
                    required
                    autoComplete="name"
                    value={name}
                    onChange={(event) => setName(event.target.value)}
                    placeholder="Jane Doe"
                    disabled={formState !== "idle"}
                    className={inputClassName}
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="book-demo-email"
                    className="text-sm font-medium text-slate-900"
                  >
                    Work Email
                  </label>
                  <input
                    id="book-demo-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="jane@school.edu"
                    disabled={formState !== "idle"}
                    className={inputClassName}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="book-demo-role"
                  className="text-sm font-medium text-slate-900"
                >
                  I am a...
                </label>
                <div className="relative">
                  <select
                    id="book-demo-role"
                    required
                    value={role}
                    onChange={(event) => setRole(event.target.value)}
                    disabled={formState !== "idle"}
                    className={`${inputClassName} appearance-none pr-11`}
                  >
                    <option value="" disabled>
                      Select your role
                    </option>
                    <option value="Special Educator">Special Educator</option>
                    <option value="Transition Coordinator">
                      Transition Coordinator
                    </option>
                    <option value="School Administrator">
                      School Administrator
                    </option>
                    <option value="Student / Parent">Student / Parent</option>
                    <option value="Workforce Development">
                      Workforce Development Specialist
                    </option>
                    <option value="Other">Other</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="book-demo-organization"
                  className="text-sm font-medium text-slate-900"
                >
                  Organisation / School
                </label>
                <input
                  id="book-demo-organization"
                  required
                  autoComplete="organization"
                  value={organization}
                  onChange={(event) => setOrganization(event.target.value)}
                  placeholder="Lakeside High School"
                  disabled={formState !== "idle"}
                  className={inputClassName}
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="book-demo-subject"
                  className="text-sm font-medium text-slate-900"
                >
                  Subject
                </label>
                <input
                  id="book-demo-subject"
                  value={subject}
                  onChange={(event) => setSubject(event.target.value)}
                  placeholder="How can we help?"
                  disabled={formState !== "idle"}
                  className={inputClassName}
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-900">
                  Preferred Time (EST)
                </label>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {timeSlots.map((time) => {
                    const selected = preferredTime === time;

                    return (
                      <button
                        key={time}
                        type="button"
                        onClick={() => setPreferredTime(time)}
                        disabled={formState !== "idle"}
                        aria-pressed={selected}
                        className={`flex h-11 items-center justify-center rounded-xl border px-3 text-sm font-medium transition ${
                          selected
                            ? "border-amber-400 bg-amber-100 text-amber-700"
                            : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                        } disabled:cursor-not-allowed disabled:opacity-60`}
                      >
                        {time}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="book-demo-notes"
                  className="text-sm font-medium text-slate-900"
                >
                  Anything you&apos;d like us to cover? (optional)
                </label>
                <textarea
                  id="book-demo-notes"
                  value={notes}
                  onChange={(event) => setNotes(event.target.value)}
                  placeholder="e.g. pricing, how to set up for a class of 30 students..."
                  disabled={formState !== "idle"}
                  className="min-h-[118px] w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-[15px] text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-700 focus:ring-4 focus:ring-blue-700/10 disabled:cursor-not-allowed disabled:opacity-60"
                />
              </div>

              <Button
                type="submit"
                disabled={formState !== "idle"}
                className="mt-1 h-14 w-full rounded-xl border-2 border-amber-400 bg-gradient-to-t from-blue-900 to-blue-700 text-base font-medium text-slate-50 shadow-none transition hover:opacity-95"
              >
                {formState === "loading" ? (
                  <>
                    <Loader2 className="mr-2 h-5 w-5 animate-spin" />
                    Sending Request...
                  </>
                ) : formState === "sent" ? (
                  <>
                    <Check className="mr-2 h-5 w-5" />
                    Request Sent
                  </>
                ) : (
                  <>
                    Book My Free Demo
                    <ArrowRight className="ml-2 h-4 w-4" />
                  </>
                )}
              </Button>
            </form>

            <p className="mt-4 text-center text-xs leading-[18px] text-slate-400">
              30-min call · No credit card · Cancel any time
            </p>
          </div>
        </motion.section>
      </div>
    </main>
  );
}
