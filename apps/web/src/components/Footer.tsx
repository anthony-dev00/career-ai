"use client";

import Link from "next/link";
import { Mail, MapPin, Phone, ArrowUp } from "lucide-react";
import Image from "next/image";

const trainingLinks = [
  { label: "Resume Analysis/Builder", href: "/features/cv-analysis" },
  { label: "AI Interview Practice", href: "/features/ai-interview" },
  { label: "Speech Coach", href: "/features/speech-analysis" },
  { label: "Work Simulations", href: "/features/work-simulations" },
];

const companyLinks = [
  { label: "About Us", href: "/#about" },
  { label: "Privacy Policy", href: "/privacy" },
  { label: "Terms of Use", href: "/terms" },
];

const supportLinks = [
  { label: "Sign In", href: "/auth/signin" },
  {
    label: "Contact Support",
    href: "mailto:info@thorneconsultingco.com",
    external: true,
  },
  {
    label: "System Status",
    href: "https://status.mythorneai.com",
    external: true,
  },
];

export function Footer() {
  return (
    <footer
      id="contact"
      className="relative bg-[#020617] px-4 pb-0 pt-16 sm:px-6 lg:px-25"
    >
      <div className="mx-auto grid max-w-360 gap-10 lg:grid-cols-[minmax(0,336px)_1fr_1fr_1fr] lg:items-start lg:gap-15">
        <div className="flex w-full max-w-[336px] flex-col gap-5">
          <div className="flex items-center gap-2">
            <Image
              src="/images/logo.png"
              alt="MyThorneAI"
              width={114}
              height={40}
              className="h-10 w-auto"
            />
          </div>

          <p className="text-[14px] leading-[20px] text-[var(--marketing-surface)]">
            MyThorneAI is a comprehensive career readiness platform that
            combines structured curriculum, hands-on skill development, and
            career coaching tools to help individuals build interview readiness,
            strengthen communication, and gain real-world workplace confidence.
          </p>

          <div className="flex flex-col gap-3">
            <div className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-[var(--marketing-surface)]" />
              <span className="text-[14px] leading-[20px] text-[var(--marketing-surface)]">
                13111 Westheimer Rd. Suite 124 Houston, TX 77077
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Mail className="h-5 w-5 shrink-0 text-[var(--marketing-surface)]" />
              <a
                href="mailto:info@thorneconsultingco.com"
                className="text-[14px] leading-[20px] text-[var(--marketing-surface)] hover:underline"
              >
                info@thorneconsultingco.com
              </a>
            </div>
            <div className="flex items-center gap-2">
              <Phone className="h-5 w-5 shrink-0 text-[var(--marketing-surface)]" />
              <a
                href="tel:8325592304"
                className="text-[14px] leading-[20px] text-[var(--marketing-surface)] hover:underline"
              >
                832-559-2304
              </a>
            </div>
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-4">
          <h3 className="text-xl font-bold leading-7 text-(--marketing-surface)">
            Training
          </h3>
          <div className="flex flex-col">
            {trainingLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="px-1 py-2 text-[14px] font-medium leading-[19px] text-[var(--marketing-surface)] transition-colors hover:text-[var(--marketing-gold)]"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-4">
          <h3 className="text-xl font-bold leading-7 text-(--marketing-surface)">
            Company
          </h3>
          <div className="flex flex-col">
            {companyLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="px-1 py-2 text-[14px] font-medium leading-[19px] text-[var(--marketing-surface)] transition-colors hover:text-[var(--marketing-gold)]"
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="flex flex-1 flex-col gap-4">
          <h3 className="text-xl font-bold leading-7 text-(--marketing-surface)">
            Support
          </h3>
          <div className="flex flex-col">
            {supportLinks.map((link) =>
              "external" in link ? (
                <a
                  key={link.href}
                  href={link.href}
                  className="px-1 py-2 text-[14px] font-medium leading-[19px] text-[var(--marketing-surface)] transition-colors hover:text-[var(--marketing-gold)]"
                >
                  {link.label}
                </a>
              ) : (
                <Link
                  key={link.href}
                  href={link.href}
                  className="px-1 py-2 text-[14px] font-medium leading-[19px] text-[var(--marketing-surface)] transition-colors hover:text-[var(--marketing-gold)]"
                >
                  {link.label}
                </Link>
              ),
            )}
          </div>
        </div>
      </div>

      <div className="mx-auto mt-12 flex max-w-360 items-center justify-between border-t border-[rgba(245,247,250,0.2)] pb-6 pt-4">
        <p className="text-[16px] leading-[24px] text-[var(--marketing-text-subtle)]">
          &copy; {new Date().getFullYear()} MyThorneAI. All rights reserved.
        </p>
      </div>

      <button
        type="button"
        onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        className="absolute right-4 top-[140px] hidden cursor-pointer flex-col items-center gap-5 text-white transition-opacity hover:opacity-80 lg:flex lg:right-25"
        aria-label="Back to top"
      >
        <ArrowUp className="h-8 w-8" />
        <span className="text-[14px] font-normal tracking-wide uppercase" style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}>
          Back to top
        </span>
      </button>
    </footer>
  );
}
