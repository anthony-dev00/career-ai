"use client";

import { Button, Avatar, Heading, Text, View, Pill } from "@instructure/ui";
import {
  ArrowLeft,
  Briefcase,
  GraduationCap,
  Target,
  Star,
  Globe,
  BarChart3,
} from "lucide-react";
import { PortfolioItemCard } from "./PortfolioItemCard";
import type { StudentPortfolio, PortfolioItem } from "@/lib/portfolio/types";
import { GoalPlanReadOnlyViewer } from "@/components/curriculum/teacher/goal-plan-viewer/GoalPlanReadOnlyViewer";
import { normalizeGoalPlan } from "@/components/curriculum/widgets/goal-plan-builder/utils";
import { PortfolioCard, DashboardCardHeading } from "./portfolio-card-primitives";

// ─── Sections (read-only variants) ───────────────────────

function AboutMeSection({
  portfolio,
  showEmail = true,
}: {
  portfolio: StudentPortfolio;
  showEmail?: boolean;
}) {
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
              {portfolio.studentName ??
                (showEmail ? portfolio.studentEmail : "Student")}
            </Heading>
            {showEmail && (
              <Text color="secondary" size="small">{portfolio.studentEmail}</Text>
            )}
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
          <Text color="secondary" size="small">No assessments added yet.</Text>
        ) : (
          <div className="space-y-3">
            {scoredItems.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5"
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
          <Text color="secondary" size="small">No work samples added yet.</Text>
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
    return { item, plan };
  });

  return (
    <PortfolioCard>
      <DashboardCardHeading icon={Target} title="Career Goals" />
      <View as="div" padding="medium">
        {goalItems.length === 0 ? (
          <Text color="secondary" size="small">No career goals added yet.</Text>
        ) : (
          <div className="space-y-4">
            {parsedPlans.map(({ item, plan }) => {
              if (plan) {
                return (
                  <div key={item.id} className="rounded-lg bg-slate-50 p-4">
                    <GoalPlanReadOnlyViewer plan={plan} />
                  </div>
                );
              }
              return (
                <div key={item.id} className="rounded-lg bg-slate-50 px-3 py-2.5">
                  <Text weight="bold" size="small">{item.title}</Text>
                  {item.description && (
                    <Text color="secondary" size="x-small">{item.description}</Text>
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

// ─── Main ─────────────────────────────────────────────────

interface PortfolioReadOnlyViewProps {
  portfolio: StudentPortfolio;
  backHref?: string;
  backLabel?: string;
  isPublic?: boolean;
}

export function PortfolioReadOnlyView({
  portfolio,
  backHref,
  backLabel,
  isPublic = false,
}: PortfolioReadOnlyViewProps) {
  const featuredCount = portfolio.items.filter((i) => i.featured).length;

  return (
    <div className="w-full px-5 py-5 md:px-8 md:py-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          {backHref && (
            <Button
              href={backHref}
              size="small"
              withBackground={false}
              renderIcon={<ArrowLeft className="h-4 w-4" />}
            >
              {backLabel ?? "Back"}
            </Button>
          )}
          <div>
            <Heading level="h1" margin="0">
              {portfolio.studentName
                ? `${portfolio.studentName}'s Portfolio`
                : "Student Portfolio"}
            </Heading>
            {isPublic && (
              <div className="flex items-center gap-1.5 mt-0.5">
                <Globe className="h-3 w-3 text-slate-500" />
                <Text color="secondary" size="small">Public portfolio</Text>
              </div>
            )}
          </div>
        </div>

        <Pill>
          {portfolio.items.length} item{portfolio.items.length !== 1 ? "s" : ""}
        </Pill>
      </div>

      <View as="div" margin="medium 0" borderWidth="0 0 small 0" display="block" />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          <AboutMeSection portfolio={portfolio} showEmail={!isPublic} />
          <SkillsSection items={portfolio.items} />
          <WorkSamplesSection items={portfolio.items} />
          <CareerGoalsSection items={portfolio.items} />
        </div>

        {/* Sidebar stats */}
        <div>
          <PortfolioCard>
            <DashboardCardHeading icon={BarChart3} title="Overview" />
            <View as="div" padding="medium" className="space-y-3">
              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5">
                <Text color="secondary" size="small">Total items</Text>
                <Text weight="bold" size="small">{portfolio.items.length}</Text>
              </div>
              <div className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2.5">
                <Text color="secondary" size="small">Featured</Text>
                <Text weight="bold" size="small">{featuredCount}</Text>
              </div>
            </View>
          </PortfolioCard>
        </div>
      </div>
    </div>
  );
}
