"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  ArrowRight,
  ChevronDown,
  Clock,
  Loader2,
  Mail,
  MapPin,
  Phone,
  Send,
} from "lucide-react";
import { PublicFaqSection } from "@/components/public/PublicFaqSection";
import { Button } from "@/components/ui/button";
import { sharedFaqItems } from "@/components/public/sharedFaqItems";
import { PillBadge } from "@/components/public/PillBadge";
import toast from "react-hot-toast";

/* ────────────────────────────────────────────────
   DATA
   ──────────────────────────────────────────────── */

const contactCards = [
  {
    icon: Mail,
    label: "Email Us",
    value: "info@thorneconsultingco.com",
    href: "mailto:info@thorneconsultingco.com",
  },
  {
    icon: Phone,
    label: "Call Us",
    value: "832-559-2304",
    href: "tel:832-559-2304",
  },
  {
    icon: MapPin,
    label: "Location",
    value: "13111 Westheimer Rd. Suite 124\nHouston, TX 77077",
    href: undefined,
  },
  {
    icon: Clock,
    label: "Response Time",
    value: "Within 1–2 business days",
    href: undefined,
  },
];

/* ────────────────────────────────────────────────
   BADGE (shared)
   ──────────────────────────────────────────────── */

/* ────────────────────────────────────────────────
   MAIN COMPONENT
   ──────────────────────────────────────────────── */

export function ContactPageClient() {
  return (
    <main>
      <HeroSection />
      <ContactSection />
      <FaqSection />
      <CtaSection />
    </main>
  );
}

/* ────────────────────────────────────────────────
   HERO
   ──────────────────────────────────────────────── */

function HeroSection() {
  return (
    <section className="relative -mt-24 overflow-hidden bg-[#0F172A] pt-24">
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
          <PillBadge variant="hero">Get in Touch</PillBadge>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.05 }}
          className="text-center"
        >
          <h1 className="text-[40px] font-bold leading-[1.12] tracking-[-1.12px] text-white sm:text-[48px] md:text-[56px]">
            We&apos;d Love to Hear from You
          </h1>
        </motion.div>

        <motion.p
          initial={{ opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="max-w-157 text-center text-[18px] leading-6.5 text-[#e5e7eb]"
        >
          Whether you&apos;re an educator, a student, or a program leader —
          we&apos;re here to help you explore what&apos;s possible with
          MyThorneAI.
        </motion.p>
      </div>
    </section>
  );
}

/* ────────────────────────────────────────────────
   CONTACT SECTION (info + form)
   ──────────────────────────────────────────────── */

function ContactSection() {
  const [formState, setFormState] = useState<"idle" | "loading" | "sent">(
    "idle",
  );
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) return;

    setFormState("loading");

    try {
      const composedMessage = `${subject ? `Subject: ${subject}\n` : ""}${role ? `Role: ${role}\n\n` : ""}${message}`;
      const res = await fetch("/api/contact-us/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, message: composedMessage }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Something went wrong");
      }

      setFormState("sent");
      setName("");
      setEmail("");
      setRole("");
      setSubject("");
      setMessage("");
      toast.success("Message sent! We'll be in touch soon.");
    } catch (err) {
      setFormState("idle");
      toast.error(
        err instanceof Error ? err.message : "Failed to send message",
      );
    }
  }

  return (
    <section className="bg-(--marketing-cream) py-10">
      <div className="mx-auto flex max-w-360 flex-col items-center px-6 py-10 md:px-12.5">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.4 }}
          className="grid w-full max-w-265 gap-x-16 gap-y-16 lg:grid-cols-[1fr_1.4fr]"
        >
          {/* ── Left: Info ────────────────────────────── */}
            <div className="flex flex-col gap-3.25">
            <PillBadge>Contact Us</PillBadge>

            <div className="text-[48px] font-bold leading-15 tracking-[-0.96px]">
              <p className="text-(--marketing-text)">Let&apos;s Start a</p>
              <p className="text-(--marketing-gold)">Conversation</p>
            </div>

            <p className="text-[18px] leading-6.5 text-(--marketing-text-muted)">
              Whether you&apos;re an educator, a student, or a program lead — we
              want to hear what you&apos;re building toward and how MyThorneAI
              can help.
            </p>

            <div className="flex flex-col gap-4 pt-2.5">
              {contactCards.map((card, i) => {
                const Icon = card.icon;
                const content = (
                  <div
                    key={i}
                    className="flex items-center gap-4 rounded-[14px] border border-(--marketing-border) bg-white px-5.75 py-5.25 transition-shadow hover:shadow-[0_4px_20px_rgba(6,11,19,0.06)]"
                  >
                    <div className="flex h-11.5 w-11.5 shrink-0 items-center justify-center rounded-[12px] bg-(--marketing-cream)">
                      <Icon className="h-6 w-6 text-(--marketing-blue-700)" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12px] font-medium leading-4.5 text-[#9ca3af]">
                        {card.label}
                      </p>
                      <p className="mt-1 whitespace-pre-line text-[14px] font-semibold leading-5 text-(--marketing-text)">
                        {card.value}
                      </p>
                    </div>
                  </div>
                );

                if (card.href) {
                  return (
                    <a
                      key={i}
                      href={card.href}
                      className="block"
                    >
                      {content}
                    </a>
                  );
                }
                return <div key={i}>{content}</div>;
              })}
            </div>
          </div>

          {/* ── Right: Form ───────────────────────────── */}
          <div className="rounded-[20px] border border-(--marketing-border) bg-white p-8 shadow-[0_12px_40px_rgba(13,27,75,0.07)]">
            {formState === "sent" ? (
              <div className="flex flex-col items-center gap-4 py-12 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#d8f1de]">
                  <Send className="h-7 w-7 text-[#2f8f4b]" />
                </div>
                <h3 className="text-[24px] font-bold tracking-[-0.48px] text-(--marketing-text)">
                  Message sent!
                </h3>
                <p className="max-w-sm text-[14px] text-[#9ca3af]">
                  Thank you for reaching out. We&apos;ll get back to you
                  within 1–2 business days.
                </p>
                <Button
                  onClick={() => setFormState("idle")}
                  variant="outline"
                  className="mt-2"
                >
                  Send another message
                </Button>
              </div>
            ) : (
              <>
                <h3 className="text-[24px] font-bold leading-8 tracking-[-0.48px] text-(--marketing-text)">
                  Send Us a Message
                </h3>
                <p className="mt-2.5 text-[14px] leading-5 text-[#9ca3af]">
                  Fill in the form and our team will get back to you shortly.
                </p>

                <form
                  onSubmit={handleSubmit}
                  className="mt-6 flex flex-col gap-2.5"
                >
                  <FormField
                    id="name"
                    label="Your Name"
                    placeholder="Jane Doe"
                    value={name}
                    onChange={setName}
                    required
                  />
                  <FormField
                    id="email"
                    label="Email Address"
                    type="email"
                    placeholder="jane@example.com"
                    value={email}
                    onChange={setEmail}
                    required
                  />
                  <SelectField
                    id="role"
                    label="I am a…"
                    value={role}
                    onChange={setRole}
                    options={[
                      "Educator / Teacher",
                      "Student",
                      "Program Director",
                      "Administrator",
                      "Parent / Guardian",
                      "Other",
                    ]}
                  />
                  <FormField
                    id="subject"
                    label="Subject"
                    placeholder="How can we help?"
                    value={subject}
                    onChange={setSubject}
                  />
                  <div>
                    <label
                      htmlFor="message"
                      className="mb-1.75 block text-[14px] font-semibold leading-5 text-(--marketing-text)"
                    >
                      Message
                    </label>
                    <textarea
                      id="message"
                      required
                      rows={5}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder="Tell us more about what you're looking for…"
                      className="w-full resize-none rounded-[10px] border border-[#e5e7eb] bg-white px-4.25 py-3.25 text-[14px] text-(--marketing-text) placeholder:text-[#9ca3af] focus:border-(--marketing-blue-700) focus:outline-none focus:ring-2 focus:ring-(--marketing-blue-700)/20"
                    />
                  </div>

                  <div className="pt-5.5">
                    <Button
                      type="submit"
                      disabled={formState === "loading"}
                      className="h-11 w-full rounded bg-linear-to-t from-(--marketing-blue-900) to-(--marketing-blue-700) text-[16px] font-normal text-white shadow-none hover:from-(--marketing-blue-900) hover:to-(--marketing-blue-700) disabled:opacity-60"
                    >
                      {formState === "loading" ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Sending…
                        </>
                      ) : (
                        <>
                          Send Message
                          <ArrowRight className="ml-1.75 h-4 w-4" />
                        </>
                      )}
                    </Button>
                  </div>
                </form>

                <p className="mt-4 text-center text-[12px] leading-[18px] text-[#9ca3af]">
                  We typically reply within 1–2 business days.
                </p>
              </>
            )}
          </div>
        </motion.div>
      </div>
    </section>
  );
}

function FormField({
  id,
  label,
  type = "text",
  placeholder,
  value,
  onChange,
  required = false,
}: {
  id: string;
  label: string;
  type?: string;
  placeholder: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.75 block text-[14px] font-semibold leading-5 text-(--marketing-text)"
      >
        {label}
      </label>
      <input
        id={id}
        type={type}
        required={required}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="h-11.5 w-full rounded-[10px] border border-[#e5e7eb] bg-white px-4.25 py-3.25 text-[14px] text-(--marketing-text) placeholder:text-[#9ca3af] focus:border-(--marketing-blue-700) focus:outline-none focus:ring-2 focus:ring-(--marketing-blue-700)/20"
      />
    </div>
  );
}

function SelectField({
  id,
  label,
  value,
  onChange,
  options,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: string[];
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-1.75 block text-[14px] font-semibold leading-5 text-(--marketing-text)"
      >
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="h-11.5 w-full appearance-none rounded-[10px] border border-[#e5e7eb] bg-white px-4.25 py-3.25 pr-10 text-[14px] text-(--marketing-text) focus:border-(--marketing-blue-700) focus:outline-none focus:ring-2 focus:ring-(--marketing-blue-700)/20"
        >
          <option value="" disabled>
            Select your role
          </option>
          {options.map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-(--marketing-text-subtle)" />
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────
   FAQ
   ──────────────────────────────────────────────── */

function FaqSection() {
  return (
    <PublicFaqSection
      items={sharedFaqItems}
      badge="Got Questions?"
      badgeVariant="default"
      iconVariant="plus"
      title={
        <>
          Frequently Asked{" "}
          <span className="text-(--marketing-gold)">Questions?</span>
        </>
      }
      classes={{
        section: "bg-[#0e2053] py-20",
        container:
          "mx-auto flex max-w-360 flex-col items-center gap-20 px-6 md:px-25",
        header: "flex flex-col items-center gap-10",
        title:
          "text-center text-[56px] font-bold leading-17 tracking-[-1.12px] text-white",
        list: "w-full max-w-236.25",
        accordion: "flex flex-col gap-4.25",
        item: "rounded-[11px] border border-(--marketing-border) bg-white px-5.25 py-3.5",
        trigger:
          "flex items-center gap-3.5 py-0 hover:no-underline [&>svg]:hidden",
        answer: "pb-2 pl-12 text-[14px] leading-5.5 text-[#475569]",
        numberBadge:
          "flex size-8.5 shrink-0 items-center justify-center rounded-[10px] bg-[#e0e7ff]",
        numberText:
          "bg-linear-to-t from-(--marketing-blue-700) to-(--marketing-blue-900) bg-clip-text text-[17px] font-bold tracking-[-0.34px] text-transparent",
        question:
          "text-left text-[14px] font-semibold tracking-[-0.28px] text-(--marketing-text)",
        iconWrap: "ml-auto flex size-7 shrink-0 items-center justify-center",
        icon: "faq-icon h-4 w-4 text-(--marketing-border-strong) transition-transform duration-200",
      }}
    />
  );
}

/* ────────────────────────────────────────────────
   CTA
   ──────────────────────────────────────────────── */

function CtaSection() {
  return (
    <section className="bg-(--marketing-cream) py-10">
      <div className="mx-auto max-w-360 px-6 md:px-12.5">
        <div className="flex flex-col items-center gap-10 rounded-[20px] bg-linear-to-t from-(--marketing-blue-900) to-(--marketing-blue-700) px-6 py-16 md:px-25">
          <PillBadge variant="hero">Get Started</PillBadge>

          <h2 className="text-center text-[40px] font-bold leading-[1.12] tracking-[-1.12px] text-white md:text-[56px]">
            Let&apos;s build your career
            <br />
            confidence together
          </h2>

          <p className="max-w-157 text-center text-[18px] leading-6.5 text-[#cbd5e1]">
            Master the skills that matter by engaging in real-world simulations
            designed to bridge the gap between learning and your dream career.
          </p>

          <Link href="/book-demo">
            <Button className="h-11 rounded-lg bg-(--marketing-cream) px-6 text-base font-normal text-[#473404] shadow-none hover:bg-(--marketing-cream)/90">
              Book a Demo Now
              <ArrowRight className="ml-1 h-4 w-4" />
            </Button>
          </Link>
        </div>
      </div>
    </section>
  );
}
