"use client";

import { useState, useCallback, useEffect } from "react";
import { Button, Pill, Avatar, Heading, Text, View } from "@instructure/ui";
import { Briefcase, Settings2, Eye, Star, GraduationCap, Target, BarChart3 } from "lucide-react";
import { GoalPlanReadOnlyViewer } from "@/components/curriculum/teacher/goal-plan-viewer/GoalPlanReadOnlyViewer";
import { normalizeGoalPlan } from "@/components/curriculum/widgets/goal-plan-builder/utils";
import Link from "next/link";
import { PortfolioBuilder } from "./PortfolioBuilder";
import { PortfolioItemCard } from "./PortfolioItemCard";
import { PortfolioShareSettings } from "./PortfolioShareSettings";
import { PortfolioPDFExport } from "./PortfolioPDFExport";
import type {
  StudentPortfolio,
  PortfolioSuggestion,
  PortfolioItem,
  PortfolioShareScope,
} from "@/lib/portfolio/types";
import { PortfolioCard, DashboardCardHeading } from "./portfolio-card-primitives";

// ─── Sections ─────────────────────────────────────────────

function AboutMeSection({ portfolio }: { portfolio: StudentPortfolio }) {
  return (
    <PortfolioCard>
      <DashboardCardHeading icon={GraduationCap} title="About Me" />
      <View as="div" padding="medium">
        <div className="flex items-center gap-4">
          <Avatar
            name={portfolio.studentName ?? portfolio.studentEmail ?? "Student"}
            size="large"
          />
          <div>
            <Heading level="h2" as="h2" margin="0">
              {portfolio.studentName || portfolio.studentEmail || "Student"}
            </Heading>
            <Text color="secondary" size="small">
              {portfolio.studentEmail}
            </Text>
          </div>
        </div>
      </View>
    </PortfolioCard>
  );
}

function SkillsSection({ items }: { items: PortfolioItem[] }) {
  const scoredItems = items
    .filter((i) =>
      ["SELF_ASSESSMENT", "SIMULATION_DEBRIEF", "INTERVIEW_TRANSCRIPT"].includes(i.itemType)
    )
    .filter((i) => i.sourceScore != null);

  return (
    <PortfolioCard>
      <DashboardCardHeading icon={GraduationCap} title="Skills & Assessments" />
      <View as="div" padding="medium">
        {scoredItems.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-4 text-center">
            <GraduationCap className="h-8 w-8 text-slate-300" />
            <Text color="secondary" size="small">
              Complete assessments and simulations to populate this section.
            </Text>
            <div className="flex items-center gap-2">
              <Link
                href="/simulations"
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-(--color-blue-primary) bg-linear-to-t from-(--color-blue-primary) to-(--dashboard-blue) px-4 py-2 text-[14px] text-blue-50 transition-opacity hover:opacity-90"
              >
                Try a Simulation
              </Link>
              <Link
                href="/interview"
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-(--marketing-blue-200) bg-white px-4 py-2 text-[14px] font-medium text-(--color-blue-primary) transition-opacity hover:opacity-90"
              >
                Practice Interview
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {scoredItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-lg bg-white/60 px-3 py-2.5"
              >
                <Text weight="bold" size="small">{item.title}</Text>
                <div className="flex items-center gap-2">
                  {item.featured && (
                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                  )}
                  <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2 py-0.5 text-[12px] font-semibold text-blue-700">
                    <BarChart3 className="h-3 w-3" />
                    {item.sourceScore!.toFixed(0)}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </View>
    </PortfolioCard>
  );
}

function WorkSamplesSection({ items }: { items: PortfolioItem[] }) {
  const workItems = items.filter((i) =>
    ["CV_DRAFT", "SPEECH_RECORDING", "JOURNAL_ENTRY", "CUSTOM"].includes(i.itemType)
  );

  return (
    <PortfolioCard>
      <DashboardCardHeading icon={Briefcase} title="Work Samples" />
      <View as="div" padding="medium">
        {workItems.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-4 text-center">
            <Briefcase className="h-8 w-8 text-slate-300" />
            <Text color="secondary" size="small">
              Build your CV, practice speeches, and complete journal entries to populate this section.
            </Text>
            <div className="flex items-center gap-2">
              <Link
                href="/cv"
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-(--color-blue-primary) bg-linear-to-t from-(--color-blue-primary) to-(--dashboard-blue) px-4 py-2 text-[14px] text-blue-50 transition-opacity hover:opacity-90"
              >
                Build your CV
              </Link>
              <Link
                href="/speech"
                className="inline-flex items-center gap-1.5 rounded-[10px] border border-(--marketing-blue-200) bg-white px-4 py-2 text-[14px] font-medium text-(--color-blue-primary) transition-opacity hover:opacity-90"
              >
                Practice Speech
              </Link>
            </div>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2">
            {workItems.map((item) => (
              <PortfolioItemCard key={item.id} item={item} readOnly />
            ))}
          </div>
        )}
      </View>
    </PortfolioCard>
  );
}

function CareerGoalsSection({ items }: { items: PortfolioItem[] }) {
  const goalItems = items.filter((i) => i.itemType === "CAREER_PLAN");

  const parsedPlans = goalItems.map((item) => {
    const content = item.content as Record<string, unknown> | null;
    const goalPlanData = content?.goalPlanData;
    const plan = normalizeGoalPlan(goalPlanData);
    const lesson = content?.lesson as { id?: string; classId?: string } | undefined;
    const lessonHref =
      lesson?.id && lesson?.classId
        ? `/curriculum/classes/${lesson.classId}/lessons/${lesson.id}`
        : null;
    return { item, plan, lessonHref };
  });

  return (
    <PortfolioCard>
      <DashboardCardHeading icon={Target} title="Career Goals" />
      <View as="div" padding="medium">
        {goalItems.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-4 text-center">
            <Target className="h-8 w-8 text-slate-300" />
            <Text color="secondary" size="small">
              Complete Goal Builder activities in your lessons to see your career plans here.
            </Text>
            <Link
              href="/curriculum"
              className="inline-flex items-center gap-1.5 rounded-[10px] border border-(--color-blue-primary) bg-linear-to-t from-(--color-blue-primary) to-(--dashboard-blue) px-4.75 py-2 text-[14px] text-blue-50 transition-opacity hover:opacity-90"
            >
              Go to Curriculum
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {parsedPlans.map(({ item, plan, lessonHref }) => {
              if (plan) {
                return (
                  <div key={item.id} className="rounded-lg bg-slate-50 p-4">
                    <GoalPlanReadOnlyViewer plan={plan} />
                    {lessonHref && (
                      <div className="mt-4 border-t border-slate-200 pt-3">
                        <Link
                          href={lessonHref}
                          className="inline-flex items-center gap-1.5 text-[13px] font-medium text-(--color-blue-primary) transition-opacity hover:opacity-80"
                        >
                          Edit in lesson <span className="text-[11px]">→</span>
                        </Link>
                      </div>
                    )}
                  </div>
                );
              }
              return (
                <div key={item.id} className="rounded-lg bg-slate-50 px-3 py-2.5">
                  <Text weight="bold" size="small">{item.title}</Text>
                  {item.description && (
                    <Text color="secondary" size="x-small">{item.description}</Text>
                  )}
                  {lessonHref && (
                    <Link
                      href={lessonHref}
                      className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-(--color-blue-primary) transition-opacity hover:opacity-80"
                    >
                      View in lesson →
                    </Link>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </View>
    </PortfolioCard>
  );
}

// ─── Main page ────────────────────────────────────────────

interface PortfolioPageProps {
  portfolio: StudentPortfolio;
  suggestions: PortfolioSuggestion[];
}

export function PortfolioPage({ portfolio, suggestions }: PortfolioPageProps) {
  const [mode, setMode] = useState<"view" | "build">("view");
  const [items, setItems] = useState<PortfolioItem[]>(portfolio.items);
  const [shareScope, setShareScope] = useState<PortfolioShareScope>(
    portfolio.settings.shareScope
  );

  useEffect(() => {
    setItems(portfolio.items);
  }, [portfolio.items]);

  useEffect(() => {
    setShareScope(portfolio.settings.shareScope);
  }, [portfolio.settings.shareScope]);

  const handleItemsChange = useCallback((updated: PortfolioItem[]) => {
    setItems(updated);
  }, []);

  const featuredCount = items.filter((i) => i.featured).length;

  const shareSettingsNode = (
    <PortfolioShareSettings
      settings={{ ...portfolio.settings, shareScope }}
      onScopeChange={setShareScope}
    />
  );

  return (
    <div className="w-full px-5 py-5 md:px-8 md:py-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Heading level="h1" margin="0">My Portfolio</Heading>
          <Text color="secondary" size="small">Curate and share your best work</Text>
        </div>
        <div className="flex items-center gap-2">
          <PortfolioPDFExport portfolio={portfolio} items={items} />
          <Button
            color={mode === "view" ? "primary" : "secondary"}
            size="small"
            onClick={() => setMode("view")}
            renderIcon={<Eye className="h-4 w-4" />}
          >
            Preview
          </Button>
          <Button
            color={mode === "build" ? "primary" : "secondary"}
            size="small"
            onClick={() => setMode("build")}
            renderIcon={<Settings2 className="h-4 w-4" />}
          >
            Builder
          </Button>
        </div>
      </div>

      <View as="div" margin="medium 0" borderWidth="0 0 small 0" display="block" />

      {mode === "view" ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 space-y-4">
            <AboutMeSection portfolio={portfolio} />
            <SkillsSection items={items} />
            <WorkSamplesSection items={items} />
            <CareerGoalsSection items={items} />
          </div>
          <div className="space-y-4">
            {shareSettingsNode}
            {/* Stats card */}
            <PortfolioCard>
              <DashboardCardHeading icon={BarChart3} title="Stats" />
              <View as="div" padding="medium" className="space-y-3">
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5">
                  <Text color="secondary" size="small">Total items</Text>
                  <Text weight="bold" size="small">{items.length}</Text>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5">
                  <Text color="secondary" size="small">Featured</Text>
                  <Text weight="bold" size="small">{featuredCount}</Text>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5">
                  <Text color="secondary" size="small">Visibility</Text>
                  <Pill>{shareScope.replace("_", " ")}</Pill>
                </div>
              </View>
            </PortfolioCard>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <PortfolioBuilder
              items={items}
              suggestions={suggestions}
              onItemsChange={handleItemsChange}
            />
          </div>
          <div className="space-y-4">{shareSettingsNode}</div>
        </div>
      )}
    </div>
  );
}
