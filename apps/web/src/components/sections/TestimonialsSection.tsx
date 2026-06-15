"use client";

import React from "react";
import { motion } from "motion/react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  BookOpenCheck,
  CheckCircle2,
  Mic2,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";
import Link from "next/link";

export function TestimonialsSection() {
  const benefits = [
    {
      title: "Apple-like calm",
      description:
        "Minimal, high-contrast UI with white, black, navy, and gold accents—built for focus and accessibility.",
      icon: Sparkles,
    },
    {
      title: "Structured guidance",
      description:
        "Every flow has pacing, reminders, and simple language so users always know what happens next.",
      icon: BookOpenCheck,
    },
    {
      title: "Confident delivery",
      description:
        "Speech and interview coaching that lowers filler words and boosts clarity without being harsh.",
      icon: Mic2,
    },
    {
      title: "Secure by design",
      description:
        "Private practice spaces with clear consent and safety cues to keep users comfortable.",
      icon: ShieldCheck,
    },
    {
      title: "Role-fit practice",
      description:
        "Clusters, roles, and simulations tailored to industry expectations, from first job to promotion.",
      icon: Target,
    },
    {
      title: "Always-on coach",
      description:
        "Guidance available anytime, with short sessions and adaptive follow-ups that respect your pace.",
      icon: CheckCircle2,
    },
  ];

  return (
    <section className="py-20 white-hero-bg relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.8 }}
          className="text-center mb-16 space-y-4"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-semibold">
            <Sparkles className="h-4 w-4 text-amber-500" />
            Customer-ready experience
          </div>
          <h2 className="text-3xl sm:text-4xl md:text-5xl font-bold text-gray-900">
            Why Choose <span className="gold-text">MyThorneAI</span>
          </h2>
          <p className="text-xl text-readable max-w-3xl mx-auto">
            Calm, premium training that looks as good as it feels—ready for your
            UI screenshots and client demos.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 sm:gap-8 lg:grid-cols-3">
          {benefits.map((benefit, index) => (
            <motion.div
              key={benefit.title}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.6, delay: index * 0.1 }}
            >
              <Card className="h-full border-gray-200 bg-white/90 elegant-shadow hover:elegant-shadow-lg transition-all duration-200 rounded-2xl">
                <CardContent className="p-5 space-y-3 sm:p-6">
                  <div className="inline-flex items-center justify-center rounded-full bg-slate-900 text-amber-200 p-3">
                    <benefit.icon className="h-5 w-5" />
                  </div>
                  <h3 className="text-xl font-semibold text-gray-900">
                    {benefit.title}
                  </h3>
                  <p className="text-readable leading-relaxed">
                    {benefit.description}
                  </p>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="mt-16 rounded-3xl border border-slate-200 bg-gradient-to-br from-slate-900 via-slate-800 to-black px-5 py-8 shadow-2xl text-white sm:px-8 sm:py-10"
        >
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="space-y-2 max-w-2xl">
              <h3 className="text-2xl font-semibold text-white">
                Ready to drop in your UI and launch?
              </h3>
              <p className="text-slate-200">
                Swap the placeholders with your application screenshots. Keep
                the smooth gradients, motion, and gold highlights for a premium,
                trustworthy feel.
              </p>
            </div>
            <div className="flex gap-3">
              <Link href="/auth/signup">
                <Button className="white-on-blue-gradient px-6 py-3 rounded-xl text-base font-semibold">
                  Get started
                </Button>
              </Link>
              <Link href="/features">
                <Button variant="outline" className="border-white/40 text-white">
                  View features
                </Button>
              </Link>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  );
}
