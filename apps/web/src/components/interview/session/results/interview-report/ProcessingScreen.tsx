"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Loader2 } from "lucide-react";
import { Flex, Heading, Text, View } from "@instructure/ui";

import { ResultsShell } from "@/components/results/ResultsShell";

const SCORING_HINTS = [
  "Stitching every answer into the scorecard…",
  "Listening for STAR structure in your stories…",
  "Reading tone, pace, and confidence cues…",
  "Cross-checking content against the target role…",
  "Writing coach notes for each dimension…",
] as const;

export function ProcessingScreen({
  sessionId,
  role,
  cluster,
}: {
  sessionId: string;
  role: string | null;
  cluster: string | null;
}) {
  const [hintIndex, setHintIndex] = useState(0);
  const [progress, setProgress] = useState(12);

  useEffect(() => {
    const id = setInterval(() => {
      setHintIndex((i) => (i + 1) % SCORING_HINTS.length);
    }, 2400);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      setProgress((p) => (p >= 92 ? 92 : p + Math.random() * 4));
    }, 1200);
    return () => clearInterval(id);
  }, []);

  const fileName = role
    ? `${role}${cluster ? ` · ${cluster}` : ""}`
    : `Interview · ${sessionId.slice(0, 6).toUpperCase()}`;

  return (
    <ResultsShell>
      <section className="rounded-lg border border-[#E8EAEC] bg-white">
        <div className="border-b border-[#E8EAEC] px-6 py-3">
          <Link
            href="/interview/overview"
            className="inline-flex items-center gap-1.5 text-[14px] font-medium text-[#6B7280] transition-colors hover:text-[#2D3B45]"
          >
            <ArrowLeft className="size-4" aria-hidden />
            Back to overview
          </Link>
        </div>

        <div className="grid gap-6 px-6 py-10 lg:grid-cols-[1fr_360px] lg:items-center">
          <div className="space-y-4">
            <View as="div">
              <Text
                size="small"
                weight="weightImportant"
                color="secondary"
                transform="uppercase"
              >
                Scoring your interview
              </Text>
            </View>
            <Heading variant="titlePageDesktop" level="h1">
              Reading the call back to you.
            </Heading>
            <Text size="medium" color="secondary">
              We&apos;re computing all eight dimensions from your transcript.
              This usually finishes within a minute of ending the call.
            </Text>

            <div className="rounded-xl border border-[#E8EAEC] bg-[#F8F9FA] p-5">
              <Flex alignItems="center" gap="small">
                <Flex.Item>
                  <Loader2 className="size-5 animate-spin text-[#0056D2]" />
                </Flex.Item>
                <Flex.Item shouldGrow shouldShrink>
                  <Text
                    size="small"
                    weight="weightImportant"
                  >
                    {SCORING_HINTS[hintIndex]}
                  </Text>
                </Flex.Item>
              </Flex>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-[#EDEEF0]">
                <div
                  className="h-full rounded-full bg-[#0056D2] transition-[width] duration-500"
                  style={{ width: `${Math.min(100, progress)}%` }}
                />
              </div>
              <p className="mt-3 text-[12px] text-[#6B7280]">
                Refresh this page in a moment — scores stream in from
                ElevenLabs after the call.
              </p>
            </div>
          </div>

          <aside className="rounded-xl border border-[#E8EAEC] bg-white p-5">
            <Text
              size="small"
              weight="weightImportant"
              color="secondary"
              transform="uppercase"
            >
              This run
            </Text>
            <View as="div" margin="x-small 0 medium 0">
              <Heading variant="titleCardRegular" level="h3">
                {fileName}
              </Heading>
            </View>
            <ul className="space-y-3 text-[13px] text-[#2D3B45]">
              <li className="flex items-start gap-2">
                <span
                  className="mt-1 inline-block size-1.5 shrink-0 rounded-full bg-[#0B7B3E]"
                  aria-hidden
                />
                <span>
                  <span className="font-semibold">Call captured.</span>{" "}
                  Transcript turns logged.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span
                  className="mt-1 inline-block size-1.5 shrink-0 rounded-full bg-[#0056D2] animate-pulse"
                  aria-hidden
                />
                <span>
                  <span className="font-semibold">Scoring in progress.</span>{" "}
                  8 dimensions evaluated across every answer.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span
                  className="mt-1 inline-block size-1.5 shrink-0 rounded-full bg-[#C7CDD1]"
                  aria-hidden
                />
                <span className="text-[#6B7280]">
                  Coach notes &amp; scout report.
                </span>
              </li>
            </ul>
          </aside>
        </div>
      </section>
    </ResultsShell>
  );
}
