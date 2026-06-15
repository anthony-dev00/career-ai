"use client";

import React, { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCVAnalysis } from "@/hooks/useCVAnalysis";
import type { CVOverviewInsights } from "@/lib/cv/history-insights";
import { Progress } from "@/components/ui/progress";
import { Button, Flex, Heading, Text, View } from "@instructure/ui";

// ─── Streaming Progress ────────────────────────────────────────────────

const STREAM_STAGES = [
  { id: "initializing", label: "Preparing" },
  { id: "extracting_pdf", label: "Reading file" },
  { id: "extracting_sections", label: "Finding sections" },
  { id: "analyzing_sections", label: "Analyzing" },
  { id: "aggregating_results", label: "Summarising" },
  { id: "completed", label: "Complete" },
];

function getStageLabel(stage?: string) {
  if (!stage) return "Preparing";
  return STREAM_STAGES.find((item) => item.id === stage)?.label || "Processing";
}

function AnalysisStreamProgress({
  sessionId,
  onComplete,
}: {
  sessionId: string;
  onComplete: () => void;
}) {
  const { data, error } = useCVAnalysis(sessionId);
  const hasCalledComplete = useRef(false);

  const streamState = data as
    | (Record<string, unknown> & {
        event_type?: string;
        analysis_ready?: boolean;
        progress?: { stage?: string; progress?: number; total_sections?: number };
        analysis?: { metadata?: { analyzed_sections?: string[] } };
      })
    | null;

  const eventType = streamState?.event_type;
  const isResultReady =
    streamState?.analysis_ready === undefined
      ? true
      : Boolean(streamState.analysis_ready);

  const progressValue = Math.max(
    0,
    Math.min(100, Math.round(streamState?.progress?.progress ?? 0)),
  );
  const currentStage = streamState?.progress?.stage ?? "initializing";
  const completedSections =
    streamState?.analysis?.metadata?.analyzed_sections ?? [];
  const totalSections = streamState?.progress?.total_sections;
  const connected = Boolean(data) && !error;

  useEffect(() => {
    if (
      eventType === "final_result" &&
      isResultReady &&
      !hasCalledComplete.current
    ) {
      hasCalledComplete.current = true;
      onComplete();
    }
  }, [eventType, isResultReady, onComplete]);

  if (error) {
    return (
      <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center gap-2 border-b border-slate-200 px-4 py-3">
          <div className="h-6 w-1.5 rounded-full bg-blue-700" aria-hidden />
          <p className="text-base font-bold text-slate-900">Analysis Error</p>
        </div>
        <div className="p-4 text-sm text-slate-600">{error}</div>
        <div className="flex gap-3 px-4 pb-4">
          <Link href="/cv/new" className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50">
            Try again
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="h-6 w-1.5 rounded-full bg-blue-700" aria-hidden />
          <div className="flex flex-col">
            <p className="text-base font-bold text-slate-900">Analyzing Your CV</p>
            <p className="text-xs text-slate-500">Real-time analysis progress</p>
          </div>
        </div>
      </div>
      <div>
        <div className="space-y-4 p-4">
          {/* Connection indicator */}
          <div className="flex items-center gap-2 text-sm text-slate-600">
            <span
              className={`h-2 w-2 rounded-full ${connected ? "bg-emerald-500" : "bg-amber-500 animate-pulse"}`}
            />
            {connected ? "Streaming in real time" : "Connecting to the live stream"}
          </div>

          {/* Stage + progress */}
          <div>
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-slate-900">{getStageLabel(currentStage)}</span>
              <span className="text-xs font-bold text-blue-950">{progressValue}%</span>
            </div>
            <Progress value={progressValue} className="mt-2 h-2 rounded-full" />
          </div>

          {/* Completed sections */}
          {completedSections.length > 0 && (
            <div className="text-xs text-slate-500">
              {completedSections.length} of {totalSections ?? completedSections.length} sections analysed
            </div>
          )}

          {/* View details link once ready */}
          {isResultReady && eventType === "final_result" && (
            <Link
              href={`/cv/overview`}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-blue-800 bg-linear-to-t from-blue-900 to-blue-700 px-4 py-2.5 text-base text-blue-100 transition-opacity hover:opacity-90"
            >
              View Detailed Analysis
              <Image
                src="/icons/vuesax/arrow-right-btn.svg"
                alt=""
                className="size-5"
                width={20}
                height={20}
              />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Card Header ─────────────────────────────────────────────────────

function renderCardHeader(
  iconSrc: string,
  title: string,
  subtitle: string,
) {
  return (
    <div
      className="flex items-center justify-between border-b border-blue-100 p-4"
      style={{
        backgroundImage:
          "linear-gradient(177deg, #bfdbfe 41.6%, #eff6ff 96.8%)",
      }}
    >
      <div className="flex items-center gap-2">
        <div className="size-11.25 shrink-0">
          <Image src={iconSrc} alt="" className="size-full" width={45} height={45} />
        </div>
        <div className="flex flex-col gap-1.25">
          <p className="font-bold text-xl leading-7 tracking-tight text-blue-950">
            {title}
          </p>
          <p className="font-normal text-xs leading-4.5 text-blue-950">
            {subtitle}
          </p>
        </div>
      </div>
    </div>
  );
}

// ─── Checklist Item ───────────────────────────────────────────────────

function ChecklistItem({
  title,
  description,
  status,
  actionLabel,
  actionTone,
  onActionClick,
}: {
  title: string;
  description: string;
  status: "strong" | "watch" | "action";
  actionLabel?: string;
  actionTone?: "primary" | "secondary";
  onActionClick?: () => void;
}) {
  return (
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-3">
        <div
          className={`flex items-center p-3 rounded-xl ${
            status === "strong"
              ? "bg-green-100"
              : status === "watch"
                ? "bg-amber-100"
                : "bg-red-100"
          }`}
        >
          <Image
            src={
              status === "strong"
                ? "/icons/vuesax/tick-circle-green.svg"
                : status === "watch"
                  ? "/icons/vuesax/info-circle.svg"
                  : "/icons/vuesax/close-circle.svg"
            }
            alt=""
            className="size-6"
            width={24}
            height={24}
          />
        </div>
        <div className="flex flex-col gap-2">
          <p className="font-medium text-lg leading-6.5 text-neutral-800">
            {title}
          </p>
          <p className="font-normal text-base leading-6 text-slate-600">
            {description}
          </p>
        </div>
      </div>

      {status === "strong" ? (
        <div className="flex shrink-0 items-center gap-1 rounded-xl bg-green-100 px-4 py-1">
          <span className="font-normal text-sm leading-5 text-green-600">
            Strong
          </span>
        </div>
      ) : actionLabel ? (
        <button
          type="button"
          disabled={!onActionClick}
          onClick={onActionClick}
          aria-label={actionLabel}
          className={`flex shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed ${
            actionTone === "primary"
              ? "bg-linear-to-t from-blue-700 to-blue-900 text-white"
              : "border border-blue-200 bg-blue-100 text-slate-800"
          }`}
        >
          <Image
            src={
              actionTone === "primary"
                ? "/icons/vuesax/sparkle-btn-white.svg"
                : "/icons/vuesax/sparkle-btn.svg"
            }
            alt=""
            className="size-5"
            width={20}
            height={20}
          />
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

// ─── Resume Skills Checklist Card ─────────────────────────────────────

function ResumeSkillsChecklistCard({
  checklist,
}: {
  checklist: CVOverviewInsights["resumeChecklist"];
}) {
  const router = useRouter();

  return (
    <div
      className="overflow-hidden rounded-2xl border-[1.5px] border-blue-200 shadow-[0_4px_40px_rgba(78,113,232,0.15)]"
      style={{
        backgroundImage:
          "linear-gradient(163deg, #bfdbfe 41.6%, #eff6ff 96.8%)",
      }}
    >
      {renderCardHeader(
        "/icons/vuesax/task.svg",
        "Resume Skills Checklist",
        "Shows how strong your resume is and which sections can be improved",
      )}
      <div className="flex flex-col gap-3 p-4">
        {checklist.map((item, index) => (
          <React.Fragment key={item.id}>
            {index > 0 && <div className="h-px w-full bg-blue-100" />}
            <ChecklistItem
              title={item.title}
              description={item.description}
              status={item.status}
              actionLabel={item.status !== "strong" ? "Improve" : undefined}
              actionTone={item.status === "action" ? "primary" : "secondary"}
              onActionClick={item.status !== "strong" ? () => router.push("/cv/new") : undefined}
            />
          </React.Fragment>
        ))}
      </div>
    </div>
  );
}

// ─── Feedback Item ────────────────────────────────────────────────────

function FeedbackItem({
  tone,
  text,
}: {
  tone: "positive" | "info";
  text: string;
}) {
  return (
    <div className="flex items-start gap-2.25">
      <Image
        src={
          tone === "positive"
            ? "/icons/vuesax/tick-circle.svg"
            : "/icons/vuesax/info-circle.svg"
        }
        alt=""
        className="mt-0.5 size-5 shrink-0"
        width={20}
        height={20}
      />
      <p className="font-normal text-base leading-6 text-slate-700">
        {text}
      </p>
    </div>
  );
}

// ─── AI Coach Feedback Card ───────────────────────────────────────────

function AICoachFeedbackCard({
  coachFeedback,
}: {
  coachFeedback: CVOverviewInsights["coachFeedback"];
}) {
  return (
    <div
      className="flex-1 overflow-hidden rounded-2xl border-[1.5px] border-blue-200 shadow-[0_4px_40px_rgba(78,113,232,0.15)]"
      style={{
        backgroundImage:
          "linear-gradient(155deg, #bfdbfe 41.6%, #eff6ff 96.8%)",
      }}
    >
      {renderCardHeader(
        "/icons/vuesax/sparkle-header.svg",
        "AI Coach Feedback",
        "AI-guided suggestions to help your resume look more professional",
      )}
      <div className="flex flex-col gap-3 p-4">
        <div className="flex flex-col gap-2">
          {coachFeedback.map((item, index) => (
            <React.Fragment key={index}>
              <FeedbackItem tone={item.tone} text={item.text} />
              {index < coachFeedback.length - 1 && (
                <div className="h-px w-full bg-blue-100" />
              )}
            </React.Fragment>
          ))}
        </div>
        {/* TODO: Wire "Apply Changes With AI" to CV builder/editor integration */}
        <button
          type="button"
          disabled
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-blue-800 bg-linear-to-t from-blue-900 to-blue-700 px-4 py-2.5 text-base text-blue-100 transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Apply Changes With AI
          <Image
            src="/icons/vuesax/arrow-right-btn.svg"
            alt=""
            className="size-5"
            width={20}
            height={20}
          />
        </button>
      </div>
    </div>
  );
}

// ─── Resume Tips Card ─────────────────────────────────────────────────

function ResumeTipsCard({ tips }: { tips: string[] }) {
  return (
    <div
      className="flex-1 overflow-hidden rounded-2xl border-[1.5px] border-blue-200 shadow-[0_4px_40px_rgba(78,113,232,0.15)]"
      style={{
        backgroundImage:
          "linear-gradient(155deg, #bfdbfe 41.6%, #eff6ff 96.8%)",
      }}
    >
      {renderCardHeader(
        "/icons/vuesax/sparkle-header.svg",
        "Resume Tips",
        "Quick, practical tips to help you improve your resume",
      )}
      <div className="flex flex-col gap-3 p-4">
        <div className="flex flex-col gap-2">
          {tips.map((tip, index) => (
            <div
              key={index}
              className="flex items-center gap-2.25 rounded-xl bg-slate-100 p-3"
            >
              <Image
                src="/icons/vuesax/tick-circle-amber.svg"
                alt=""
                className="size-5 shrink-0"
                width={20}
                height={20}
              />
              <p className="font-normal text-base leading-6 text-slate-700">
                {tip}
              </p>
            </div>
          ))}
        </div>
        {/* TODO: Wire "Apply Changes With AI" to CV builder/editor integration */}
        <button
          type="button"
          disabled
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-blue-800 bg-linear-to-t from-blue-900 to-blue-700 px-4 py-2.5 text-base text-blue-100 transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Apply Changes With AI
          <Image
            src="/icons/vuesax/arrow-right-btn.svg"
            alt=""
            className="size-5"
            width={20}
            height={20}
          />
        </button>
      </div>
    </div>
  );
}

// ─── Resume Snapshot Card (Score Meter) ───────────────────────────────

function ResumeSnapshotCard({
  latestScore,
  sectionsFound,
  latestSessionId,
}: {
  latestScore: number;
  sectionsFound: CVOverviewInsights["sectionsFound"];
  latestSessionId?: string;
}) {
  const gradientId = useId();
  const clampedScore = Math.max(0, Math.min(100, Math.round(latestScore)));

  const radius = 80;
  const circumference = Math.PI * radius;
  const scoreArc = (clampedScore / 100) * circumference;

  const sectionIcon = (status: "complete" | "warning" | "missing") => {
    switch (status) {
      case "complete":
        return "/icons/vuesax/tick-circle-green.svg";
      case "warning":
        return "/icons/vuesax/info-circle-blue.svg";
      case "missing":
        return "/icons/vuesax/close-circle.svg";
    }
  };

  return (
    <div
      className="overflow-hidden rounded-2xl border-[1.5px] border-blue-200 shadow-[0_4px_40px_rgba(78,113,232,0.15)]"
      style={{
        backgroundImage:
          "linear-gradient(158deg, #bfdbfe 41.6%, #eff6ff 96.8%)",
      }}
    >
      {renderCardHeader(
        "/icons/vuesax/chart-2.svg",
        "Resume Snapshot",
        "Shows how strong your resume is and which sections can be improved",
      )}
      <div
        style={{
          backgroundImage:
            "linear-gradient(122deg, #fff5e9 44.7%, #fed490 160%)",
        }}
      >
        {/* Score meter */}
        <div className="flex flex-col items-center justify-center px-4 pt-4">
          <div className="relative flex items-center justify-center">
            <svg
              width="200"
              height="110"
              viewBox="0 0 200 110"
              className="overflow-visible"
              aria-hidden="true"
            >
              <path
                d="M 20 100 A 80 80 0 0 1 180 100"
                fill="none"
                stroke="var(--color-neutral-200, #e5e7eb)"
                strokeWidth="16"
                strokeLinecap="round"
              />
              <path
                d="M 20 100 A 80 80 0 0 1 180 100"
                fill="none"
                stroke={`url(#${gradientId})`}
                strokeWidth="16"
                strokeLinecap="round"
                strokeDasharray={`${scoreArc} ${circumference}`}
              />
              <defs>
                <linearGradient
                  id={gradientId}
                  x1="0%"
                  y1="0%"
                  x2="100%"
                  y2="0%"
                >
                  <stop offset="0%" stopColor="var(--color-blue-600, #2563eb)" />
                  <stop offset="100%" stopColor="var(--color-blue-900, #1e3a8a)" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute top-10 flex flex-col items-center">
              <p className="flex items-baseline gap-0.5">
                <span className="font-semibold text-2xl tracking-tight text-blue-700">
                  {clampedScore}
                </span>
                <span className="font-normal text-sm text-slate-600">
                  /100
                </span>
              </p>
              <p className="font-normal text-sm leading-5 text-slate-500">
                Score
              </p>
            </div>
          </div>
        </div>

        {/* Divider */}
        <div className="mx-4 h-px bg-blue-100" />

        {/* Section Found */}
        <div className="flex flex-col gap-4 p-4">
          <p className="font-semibold text-xl tracking-tight text-slate-900">
            Section Found
          </p>
          <div className="flex flex-col gap-2">
            {sectionsFound.map((section) => (
              <div key={section.id} className="flex items-center gap-2.25">
                <Image
                  src={sectionIcon(section.status)}
                  alt=""
                  className="size-5 shrink-0"
                  width={20}
                  height={20}
                />
                <p className="font-normal text-lg leading-6.5 text-slate-700">
                  {section.label}
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* View Results button */}
        <div className="px-4 pb-4">
          <Link
            href={latestSessionId ? `/cv/${latestSessionId}/results` : "/cv/history"}
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-amber-700 px-4 py-2.5 text-base text-amber-50 transition-opacity hover:opacity-90"
            style={{
              backgroundImage:
                "linear-gradient(180deg, #fbbf24 0%, #d4a11d 100%)",
            }}
          >
            View Results
            <Image
              src="/icons/vuesax/arrow-right-btn.svg"
              alt=""
              className="size-5"
              width={20}
              height={20}
            />
          </Link>
        </div>
      </div>
    </div>
  );
}

// ─── AI Voice Bubble ──────────────────────────────────────────────────

function AIVoiceBubble() {
  return (
    <div className="rounded-xl bg-linear-to-b from-blue-600 to-blue-900 px-5 py-6 shadow-lg">
      <div className="flex items-start gap-3">
        <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-[18px] bg-blue-100 p-3">
          <Image src="/icons/vuesax/ai-bot.svg" alt="" className="size-10" width={40} height={40} />
        </div>
        <p className="pt-1 font-normal text-base leading-6 text-white">
          &ldquo;Hi! I&apos;m your AI career buddy. Once you upload your CV,
          I&apos;ll help you spot hidden opportunities!&rdquo;
        </p>
      </div>
    </div>
  );
}

// ─── Next Step for You Card ───────────────────────────────────────────

function NextStepCard({
  nextSteps,
}: {
  nextSteps: CVOverviewInsights["nextSteps"];
}) {
  // MVP: checked state is local-only and resets on navigation. Persist via API when backend supports it.
  const [checkedItems, setCheckedItems] = useState<Set<string>>(() => {
    const initial = new Set<string>();
    nextSteps.forEach((step) => {
      if (step.completed) initial.add(step.id);
    });
    return initial;
  });

  // Resync when parent refreshes insights (e.g. after re-fetch)
  React.useEffect(() => {
    setCheckedItems(new Set(nextSteps.filter((s) => s.completed).map((s) => s.id)));
  }, [nextSteps]);

  const toggleItem = (id: string) => {
    setCheckedItems((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  return (
    <div
      className="overflow-hidden rounded-2xl border-[1.5px] border-blue-200 shadow-[0_4px_40px_rgba(78,113,232,0.15)]"
      style={{
        backgroundImage:
          "linear-gradient(170deg, #bfdbfe 41.6%, #eff6ff 96.8%)",
      }}
    >
      {renderCardHeader(
        "/icons/vuesax/target.svg",
        "Next Step for You",
        "Based on your latest resume, these are the most helpful changes you can make next",
      )}
      <div
        style={{
          backgroundImage:
            "linear-gradient(150deg, #fff5e9 44.7%, #fed490 160%)",
        }}
      >
        <div className="flex flex-col gap-4 p-4">
          <div className="flex flex-col gap-2">
            {nextSteps.map((step) => {
              const isChecked = checkedItems.has(step.id);
              return (
                <div key={step.id} className="flex items-center gap-2.25">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isChecked}
                    onClick={() => toggleItem(step.id)}
                    className={`flex size-5 shrink-0 items-center justify-center rounded-lg p-2 transition-colors ${
                      isChecked ? "bg-blue-800" : "border border-blue-800"
                    }`}
                    aria-label={
                      isChecked
                        ? `Uncheck ${step.label}`
                        : `Check ${step.label}`
                    }
                  >
                    {isChecked && (
                      <Image
                        src="/icons/vuesax/checkbox-check.svg"
                        alt=""
                        className="size-3"
                        width={12}
                        height={12}
                      />
                    )}
                  </button>
                  <p className="font-normal text-lg leading-6.5 text-slate-700">
                    {step.label}
                  </p>
                </div>
              );
            })}
          </div>
          {/* TODO: Wire "Apply Changes With AI" to CV builder/editor integration */}
          <button
            type="button"
            disabled
            className="flex w-full items-center justify-center gap-2 rounded-2xl border border-blue-800 bg-linear-to-t from-blue-900 to-blue-700 px-4 py-2.5 text-base text-blue-100 transition-opacity hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Apply Changes With AI
            <Image
              src="/icons/vuesax/arrow-right-btn.svg"
              alt=""
              className="size-5"
              width={20}
              height={20}
            />
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────────────

interface CVOverviewClientProps {
  insights: CVOverviewInsights;
  activeSessionId?: string | null;
  activeSessionStatus?: string | null;
}

export function CVOverviewClient({
  insights,
  activeSessionId,
  activeSessionStatus,
}: CVOverviewClientProps) {
  const router = useRouter();

  const isStreaming =
    activeSessionId &&
    activeSessionStatus !== "completed" &&
    activeSessionStatus !== null;

  const handleStreamComplete = React.useCallback(() => {
    // Skip re-refresh if the server-rendered snapshot is already final
    if (activeSessionStatus === "completed") return;
    router.refresh();
  }, [activeSessionStatus, router]);

  if (insights.totalAnalyses === 0 && !isStreaming) {
    return (
      <View
        as="section"
        background="primary"
        borderRadius="medium"
        borderWidth="small"
        borderColor="primary"
        shadow="resting"
        padding="large medium"
        textAlign="center"
      >
        <Flex direction="column" alignItems="center" gap="small">
          <Flex.Item>
            <View
              as="div"
              display="inline-block"
              background="brand"
              borderRadius="circle"
              padding="small"
            >
              <Image
                src="/icons/vuesax/document-text.svg"
                alt=""
                className="size-8"
                width={32}
                height={32}
              />
            </View>
          </Flex.Item>
          <Flex.Item>
            <Heading level="h3" as="p" margin="0">
              No analyses yet
            </Heading>
            <Text size="small" color="secondary" as="p">
              Upload your resume to get personalized feedback and insights.
            </Text>
          </Flex.Item>
          <Flex.Item>
            <Button as={Link} color="primary" href="/cv/new">
              Analyze my resume
            </Button>
          </Flex.Item>
        </Flex>
      </View>
    );
  }

  return (
    <div className="flex flex-wrap gap-3.75">
      <div className="flex min-w-0 flex-1 flex-col gap-3.75">
        {/* Streaming progress replaces checklist when analysis is active */}
        {isStreaming && activeSessionId ? (
          <AnalysisStreamProgress
            sessionId={activeSessionId}
            onComplete={handleStreamComplete}
          />
        ) : (
          <ResumeSkillsChecklistCard checklist={insights.resumeChecklist} />
        )}

        <div className="flex flex-col gap-3.75 md:flex-row">
          <AICoachFeedbackCard coachFeedback={insights.coachFeedback} />
          <ResumeTipsCard tips={insights.resumeTips} />
        </div>
      </div>

      <div className="hidden w-120 shrink-0 flex-col gap-3.75 lg:flex">
        {!isStreaming && (
          <ResumeSnapshotCard
            latestScore={insights.latestScore}
            sectionsFound={insights.sectionsFound}
            latestSessionId={insights.latestSessionId}
          />
        )}
        <AIVoiceBubble />
        <NextStepCard nextSteps={insights.nextSteps} />
      </div>
    </div>
  );
}
