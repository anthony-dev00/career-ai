"use client";

/**
 * CV Scout Report — orchestrator.
 *
 * CarFax-style layout: headline first, section index, the heatmap, then
 * one big scannable table of findings. Detail cards are still here below
 * for deep dives, but the top of the page is now optimised for the
 * "what matters?" scan in under 30 seconds.
 *
 * Zone order:
 *   1.  Headline strip (score + verdict + meta — replaces 2-card hero)
 *   2.  Section stoplight (12-chip index)
 *   3.  Robot test (CarFax-style heatmap, promoted from bottom)
 *   4.  Vital signs (legacy 6-up — will rework in Phase 2)
 *   5.  Try this next (single top critical edit — full-bleed callout)
 *   6.  Findings table (replaces Quick / Medium / Deep lanes)
 *   7.  Section diagnostics (per-section deep dive)
 *   8.  Rewrite lab (before/after pairs)
 *   9.  CV X-ray (full extracted cv_data)
 *  10.  Technical detail (instructor view)
 *  11.  Footer
 *
 * Every implementation detail lives in `./cv-report/`. This file only wires
 * data through.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Button,
  Flex,
  Heading,
  Pill,
  Text,
  ToggleDetails,
  View,
} from "@instructure/ui";

import { ReturnToLesson } from "@/components/curriculum/shared/ReturnToLesson";
import {
  KeyValueGrid,
  ResultsShell,
  deriveResultsVerdict,
} from "@/components/results/ResultsShell";
import { useCurriculumCompletion } from "@/hooks/useCurriculumCompletion";
import { cn, safeReturnTo } from "@/lib/utils";
import type { MomentumStats } from "@/lib/insights/speech";
import {
  type AchievementsAnalysis,
  type AnalysisStatus,
  type CertificationsAnalysis,
  type ContactAnalysis,
  type EducationAnalysis,
  type ExperienceAnalysis,
  type LanguagesAnalysis,
  type PartialCVAnalysisResponse,
  type ProjectsAnalysis,
  type PublicationsAnalysis,
  type RecommendationItem,
  type ReferencesAnalysis,
  type SkillsAnalysis,
  type SummaryAnalysis,
  type VolunteerAnalysis,
} from "@/types/cv";

import {
  AchievementsCard,
  CertificationsCard,
  ContactCard,
  CVXRay,
  EducationCard,
  emojiForReaction,
  ExperienceCard,
  FindingsTable,
  formatDate,
  gatherAtsFlags,
  gatherRecs,
  GenericSectionCard,
  HeadlineStrip,
  LanguagesCard,
  pctText,
  priorityClass,
  priorityWeight,
  ProjectsCard,
  PublicationsCard,
  RecCard,
  ReferencesCard,
  RewriteLab,
  RobotTestHeatmap,
  Scorecard,
  ScoutCard,
  SectionCardWrapper,
  SectionStoplight,
  sectionScoreOf,
  SECTION_META,
  SECTION_ORDER,
  SkillsCard,
  SummaryCard,
  summarizeSection,
  VolunteerCard,
  Zone,
  type SectionKey,
} from "./cv-report";

/* ─── Public types ─── */

export interface CVScoutReportProps {
  analysisData: PartialCVAnalysisResponse;
  sessionId: string;
  overallScore: number | null;
  siblingDelta: number | null;
  isFirstRun: boolean;
  momentum?: MomentumStats;
  isPersonalBest?: boolean;
  sessionInfo: {
    fileName: string;
    fileSize?: number | null;
    userId?: string;
    createdAt: string;
    updatedAt?: string;
    completedAt?: string;
    status: AnalysisStatus;
  };
  returnTo?: string | null;
  curriculumClassId?: string | null;
  curriculumLessonId?: string | null;
}

/* ─── Component ─── */

export default function CVScoutReport(props: CVScoutReportProps) {
  const {
    analysisData,
    sessionId,
    overallScore,
    siblingDelta,
    isFirstRun,
    momentum,
    isPersonalBest,
    sessionInfo,
    returnTo,
    curriculumClassId,
    curriculumLessonId,
  } = props;

  const router = useRouter();
  const persistedRef = useRef(false);
  useCurriculumCompletion(sessionId);
  const safeReturn = safeReturnTo(returnTo);

  useEffect(() => {
    if (!curriculumClassId || !curriculumLessonId || persistedRef.current)
      return;
    async function persistToolSession() {
      try {
        const response = await fetch(
          `/api/curriculum/classes/${curriculumClassId}/lessons/${curriculumLessonId}/tool-session`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              toolType: "CV_ANALYSIS",
              sessionId,
              status: "COMPLETED",
              score: overallScore,
              completedAt: sessionInfo.completedAt ?? null,
            }),
          },
        );
        if (!response.ok) {
          const t = await response.text();
          console.error("Failed to persist tool session:", response.status, t);
        }
      } catch (e) {
        console.error("Error persisting tool session:", e);
      }
    }
    persistedRef.current = true;
    void persistToolSession();
  }, [
    curriculumClassId,
    curriculumLessonId,
    overallScore,
    sessionId,
    sessionInfo.completedAt,
  ]);

  const bundle = analysisData.analysis ?? undefined;
  const overall = bundle?.overall ?? null;

  const allRecs = useMemo(
    () =>
      gatherRecs(bundle).sort(
        (a, b) => priorityWeight(a.priority) - priorityWeight(b.priority),
      ),
    [bundle],
  );
  const allFlags = useMemo(() => gatherAtsFlags(bundle), [bundle]);

  const sectionScores = useMemo(
    () =>
      SECTION_ORDER.map((key) => ({
        key,
        label: SECTION_META[key].label,
        score: sectionScoreOf(bundle, key),
        present: Boolean(bundle?.[key]),
      })),
    [bundle],
  );
  const presentSections = sectionScores.filter((s) => s.present);
  const sectionsPresent = presentSections.length;


  const strongest = presentSections
    .slice()
    .sort((a, b) => (b.score ?? 0) - (a.score ?? 0))[0];
  const weakest = presentSections
    .slice()
    .sort((a, b) => (a.score ?? 0) - (b.score ?? 0))[0];

  // Feeds the ScoutCard's footer (strength + weakness lines).
  const scoutSummaries = presentSections.map((s) => ({
    key: s.key,
    label: s.label,
    score: s.score,
  }));

  const { verdict, helper } = deriveResultsVerdict({
    score: overallScore,
    delta: siblingDelta,
    module: "cv",
    firstRun: isFirstRun,
    strongest: strongest?.label?.toLowerCase(),
    weakest: weakest?.label?.toLowerCase(),
  });

  const emoji = emojiForReaction(
    overallScore,
    Boolean(isPersonalBest),
    isFirstRun,
    siblingDelta,
  );

  const topRec = allRecs.find(
    (r) => r.priority === "critical" || r.priority === "high",
  );

  const rewrites = allRecs.filter(
    (r) =>
      typeof r.example_fix === "string" && r.example_fix.trim().length > 0,
  );

  const safeMomentum: MomentumStats =
    momentum ?? { streakDays: 0, runsThisWeek: 0, totalRuns: 1 };

  const persistQuery = (() => {
    const search = new URLSearchParams();
    const params: Record<string, string | undefined> = {
      curriculumClassId: curriculumClassId ?? undefined,
      curriculumLessonId: curriculumLessonId ?? undefined,
      returnTo: safeReturn ?? undefined,
    };
    for (const [k, v] of Object.entries(params)) {
      if (typeof v === "string" && v.length > 0) search.set(k, v);
    }
    const s = search.toString();
    return s ? `?${s}` : "";
  })();

  // ─── Section accordion state ───
  // All sections start collapsed. Stoplight chip clicks (which navigate to
  // #scout-section-<key> hash anchors) auto-open the target so the user
  // doesn't have to expand manually after the smooth-scroll.
  const presentKeys = useMemo(
    () => SECTION_ORDER.filter((k) => Boolean(bundle?.[k])),
    [bundle],
  );
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({});
  const toggleSection = useCallback((key: SectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  }, []);
  const expandAll = useCallback(() => {
    const next: Record<string, boolean> = {};
    for (const k of presentKeys) next[k] = true;
    setOpenSections(next);
  }, [presentKeys]);
  const collapseAll = useCallback(() => setOpenSections({}), []);

  useEffect(() => {
    function applyHash() {
      const hash =
        typeof window !== "undefined" ? window.location.hash : "";
      const m = hash.match(/^#scout-section-(\w+)$/);
      if (!m) return;
      const k = m[1] as SectionKey;
      if (!SECTION_ORDER.includes(k)) return;
      setOpenSections((prev) => (prev[k] ? prev : { ...prev, [k]: true }));
    }
    applyHash();
    window.addEventListener("hashchange", applyHash);
    return () => window.removeEventListener("hashchange", applyHash);
  }, []);

  const openCount = presentKeys.filter((k) => openSections[k]).length;

  /** Render a section card body by switch — keeps the top-level JSX terse. */
  function renderSectionBody(key: SectionKey, recs: RecommendationItem[], flags: string[]): React.ReactNode {
    switch (key) {
      case "contact":
        return <ContactCard a={bundle!.contact as ContactAnalysis} />;
      case "summary":
        return <SummaryCard a={bundle!.summary as SummaryAnalysis} />;
      case "experience":
        return <ExperienceCard a={bundle!.experience as ExperienceAnalysis} />;
      case "education":
        return <EducationCard a={bundle!.education as EducationAnalysis} />;
      case "skills":
        return <SkillsCard a={bundle!.skills as SkillsAnalysis} />;
      case "projects":
        return <ProjectsCard a={bundle!.projects as ProjectsAnalysis} />;
      case "certifications":
        return (
          <CertificationsCard
            a={bundle!.certifications as CertificationsAnalysis}
          />
        );
      case "achievements":
        return (
          <AchievementsCard a={bundle!.achievements as AchievementsAnalysis} />
        );
      case "languages":
        return <LanguagesCard a={bundle!.languages as LanguagesAnalysis} />;
      case "publications":
        return (
          <PublicationsCard a={bundle!.publications as PublicationsAnalysis} />
        );
      case "volunteer":
        return <VolunteerCard a={bundle!.volunteer as VolunteerAnalysis} />;
      case "references":
        return <ReferencesCard a={bundle!.references as ReferencesAnalysis} />;
      default:
        return <GenericSectionCard recs={recs} flags={flags} />;
    }
  }

  return (
    <ResultsShell>
      {curriculumClassId && curriculumLessonId ? (
        <ReturnToLesson className="gap-2" />
      ) : null}

      {/* 1. HEADLINE STRIP — replaces two-card hero */}
      <Zone index={0}>
        <HeadlineStrip
          score={overallScore}
          emoji={emoji}
          verdict={verdict}
          helper={helper}
          fileName={sessionInfo.fileName}
          createdAt={sessionInfo.createdAt}
          sectionsPresent={sectionsPresent}
          totalSections={SECTION_ORDER.length}
          momentum={safeMomentum}
          isPersonalBest={Boolean(isPersonalBest)}
          delta={siblingDelta}
          backHref={`/cv/overview${persistQuery}`}
        />
      </Zone>

      {/* 2. SECTION STOPLIGHT — 12-chip CarFax-style index */}
      <Zone index={1}>
        <SectionStoplight bundle={bundle} />
      </Zone>

      {/* 3. ROBOT TEST — promoted up here from below; pairs with the
            stoplight as the "at-a-glance" health row */}
      <Zone index={2}>
        <RobotTestHeatmap bundle={bundle} flags={allFlags} />
      </Zone>

      {/* 4. SCORECARD — 4 plain-English tiles + bonus row */}
      <Zone index={3}>
        <Scorecard overall={overall} />
      </Zone>

      {/* 5. SCOUT CARD — collectible foiled trading card */}
      <Zone index={4}>
        <ScoutCard
          score={overallScore}
          emoji={emoji}
          fileName={sessionInfo.fileName}
          overall={overall}
          sectionSummaries={scoutSummaries}
        />
      </Zone>

      {/* 6. TRY THIS NEXT */}
      {topRec ? (
        <Zone index={5}>
          <View
            as="section"
            background="primary"
            borderWidth="medium"
            borderColor={topRec.priority === "critical" ? "danger" : "info"}
            borderRadius="medium"
            padding="large"
          >
            <Flex alignItems="start" gap="medium">
              <Flex.Item>
                <span className="text-[32px]" aria-hidden>
                  ✨
                </span>
              </Flex.Item>
              <Flex.Item shouldGrow shouldShrink>
                <Text
                  size="small"
                  weight="weightImportant"
                  color="secondary"
                  transform="uppercase"
                >
                  Try this next
                </Text>
                <View as="div" margin="x-small 0 small 0">
                  <Heading variant="titleSection" level="h2">
                    {topRec.title}
                  </Heading>
                </View>
                <p className="text-[16px] leading-relaxed text-[#2D3B45]">
                  {topRec.action}
                </p>
                <View as="div" margin="small 0 0 0">
                  <Flex gap="x-small" wrap="wrap">
                    <Flex.Item>
                      <Pill color="primary">{topRec.sectionLabel}</Pill>
                    </Flex.Item>
                    {topRec.priority ? (
                      <Flex.Item>
                        <span
                          className={cn(
                            "inline-flex items-center rounded-md px-2 py-1 text-[12px] font-semibold uppercase tracking-[0.08em]",
                            priorityClass(topRec.priority),
                          )}
                        >
                          {topRec.priority}
                        </span>
                      </Flex.Item>
                    ) : null}
                    {topRec.effort ? (
                      <Flex.Item>
                        <Pill color="primary">{topRec.effort} effort</Pill>
                      </Flex.Item>
                    ) : null}
                  </Flex>
                </View>
              </Flex.Item>
            </Flex>
          </View>
        </Zone>
      ) : null}

      {/* 7. FINDINGS TABLE — replaces Quick wins / Medium lift / Deep work
            lanes. One filterable table, expandable rows. */}
      <Zone index={6}>
        <FindingsTable
          recs={allRecs}
          onOpenInBuilder={() => {
            const qs = persistQuery;
            window.open(
              `/cv/${sessionId}/builder${qs}`,
              "_blank",
              "noopener,noreferrer",
            );
          }}
        />
      </Zone>

      {/* 8. SECTION DIAGNOSTICS — collapsed by default, click row to expand */}
      <Zone index={7}>
      <section className="rounded-lg border border-[#E8EAEC] bg-white">
        <header className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E8EAEC] px-6 py-4">
          <div>
            <h2 className="text-[20px] font-semibold leading-tight tracking-tight text-[#2D3B45]">
              Section diagnostics
            </h2>
            <p className="mt-1 text-[14px] leading-snug text-[#6B7280]">
              <span className="font-semibold text-[#2D3B45]">
                {presentSections.length}
              </span>{" "}
              section{presentSections.length === 1 ? "" : "s"} detected. Click
              any row to see the full breakdown.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={openCount === presentKeys.length ? collapseAll : expandAll}
              className="inline-flex items-center gap-2 rounded-md border border-[#E8EAEC] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#2D3B45] transition-colors hover:bg-[#F8F9FA]"
            >
              {openCount === presentKeys.length ? "Collapse all" : "Expand all"}
            </button>
            {openCount > 0 && openCount < presentKeys.length ? (
              <button
                type="button"
                onClick={collapseAll}
                className="inline-flex items-center gap-2 rounded-md border border-[#E8EAEC] bg-white px-3 py-1.5 text-[13px] font-semibold text-[#6B7280] transition-colors hover:bg-[#F8F9FA]"
              >
                Collapse all
              </button>
            ) : null}
          </div>
        </header>
        <div className="space-y-3 p-6">
          {presentKeys.map((key) => {
            const node = bundle?.[key] as
              | {
                  recommendations?: RecommendationItem[];
                  ats_flags?: string[];
                }
              | null;
            const recsCount = node?.recommendations?.length ?? 0;
            const flagsCount = node?.ats_flags?.length ?? 0;
            const score = sectionScoreOf(bundle, key);
            const flags = node?.ats_flags ?? [];
            const recs = node?.recommendations ?? [];
            const summary = summarizeSection(bundle, key);
            const isOpen = Boolean(openSections[key]);
            return (
              <SectionCardWrapper
                key={key}
                sectionKey={key}
                score={score}
                recsCount={recsCount}
                flagsCount={flagsCount}
                summary={summary}
                isOpen={isOpen}
                onToggle={() => toggleSection(key)}
              >
                {renderSectionBody(key, recs, flags)}
                {recs.length > 0 ? (
                  <details className="rounded-lg border border-[#E8EAEC] bg-white">
                    <summary className="cursor-pointer px-4 py-3 text-[14px] font-semibold uppercase tracking-[0.06em] text-[#2D3B45]">
                      Coach notes for this section ({recs.length})
                    </summary>
                    <ul className="space-y-3 border-t border-[#E8EAEC] p-4">
                      {recs.map((rec, i) => (
                        <li key={i}>
                          <RecCard
                            rec={{
                              ...rec,
                              section: key,
                              sectionLabel: SECTION_META[key].label,
                            }}
                          />
                        </li>
                      ))}
                    </ul>
                  </details>
                ) : null}
              </SectionCardWrapper>
            );
          })}
        </div>
      </section>

      </Zone>

      {/* 9. REWRITE LAB */}
      <Zone index={8}>
        <RewriteLab rewrites={rewrites} />
      </Zone>

      {/* 10. CV X-RAY */}
      <Zone index={9}>
        <CVXRay cv={analysisData.cv_data} />
      </Zone>

      {/* 11. TECHNICAL DETAIL */}
      <Zone index={10}>
      <View
        as="section"
        background="primary"
        borderWidth="small"
        borderColor="primary"
        borderRadius="medium"
      >
        <View as="div" padding="medium">
          <ToggleDetails summary="Technical detail (instructor view)">
            <View as="div" margin="medium 0 0 0">
              <div className="space-y-4">
                <KeyValueGrid
                  rows={[
                    { label: "Session ID", value: sessionId },
                    { label: "User ID", value: sessionInfo.userId ?? "—" },
                    { label: "File name", value: sessionInfo.fileName },
                    {
                      label: "File size",
                      value:
                        typeof sessionInfo.fileSize === "number" &&
                        sessionInfo.fileSize > 0
                          ? `${(sessionInfo.fileSize / 1024).toFixed(1)} KB`
                          : "—",
                    },
                    { label: "Status", value: sessionInfo.status },
                    {
                      label: "Created",
                      value: formatDate(sessionInfo.createdAt),
                    },
                    {
                      label: "Updated",
                      value: sessionInfo.updatedAt
                        ? formatDate(sessionInfo.updatedAt)
                        : "—",
                    },
                    {
                      label: "Completed",
                      value: sessionInfo.completedAt
                        ? formatDate(sessionInfo.completedAt)
                        : "—",
                    },
                  ]}
                  columns={2}
                />
                <KeyValueGrid
                  rows={[
                    {
                      label: "Overall score",
                      value:
                        overallScore === null ? "—" : `${overallScore}/100`,
                    },
                    {
                      label: "Bullet quality",
                      value:
                        overall?.bullet_quality_score === null ||
                        overall?.bullet_quality_score === undefined
                          ? "—"
                          : `${Math.round(overall.bullet_quality_score)}/100`,
                    },
                    {
                      label: "Role alignment",
                      value:
                        overall?.role_alignment_score === null ||
                        overall?.role_alignment_score === undefined
                          ? "—"
                          : `${Math.round(overall.role_alignment_score)}/100`,
                    },
                    {
                      label: "Readability grade",
                      value:
                        overall?.readability_grade === null ||
                        overall?.readability_grade === undefined
                          ? "—"
                          : `Grade ${overall.readability_grade}`,
                    },
                    {
                      label: "Impact density",
                      value: pctText(overall?.impact_density ?? null),
                    },
                    {
                      label: "Quantified bullets",
                      value: pctText(overall?.quantified_bullets_ratio ?? null),
                    },
                    {
                      label: "Verb diversity",
                      value: pctText(overall?.action_verb_diversity ?? null),
                    },
                    {
                      label: "Redundant bullets",
                      value: overall?.redundant_bullets_count ?? "—",
                    },
                    {
                      label: "Sections detected",
                      value: `${sectionsPresent} / ${SECTION_ORDER.length}`,
                    },
                    { label: "Total recommendations", value: allRecs.length },
                    { label: "Total ATS flags", value: allFlags.length },
                  ]}
                  columns={2}
                />
                {analysisData?.progress ? (
                  <KeyValueGrid
                    rows={[
                      { label: "Stage", value: analysisData.progress.stage },
                      {
                        label: "Progress",
                        value: `${Math.round((analysisData.progress.progress ?? 0) * 100)}%`,
                      },
                      {
                        label: "Message",
                        value: analysisData.progress.message,
                      },
                      {
                        label: "Total sections",
                        value: analysisData.progress.total_sections,
                      },
                    ]}
                    columns={2}
                  />
                ) : null}
                {bundle?.metadata &&
                typeof bundle.metadata === "object" &&
                Object.keys(bundle.metadata).length > 0 ? (
                  <pre className="max-h-[420px] overflow-auto rounded-md border border-[#E8EAEC] bg-[#F8F9FA] px-4 py-3 text-[12px] leading-relaxed text-[#2D3B45]">
                    {JSON.stringify(bundle.metadata, null, 2)}
                  </pre>
                ) : null}
              </div>
            </View>
          </ToggleDetails>
        </View>
      </View>
      </Zone>

      {/* 12. FOOTER */}
      <Zone index={11}>
        <Flex
          justifyItems="space-between"
          alignItems="center"
          gap="medium"
          wrap="wrap"
        >
          <Flex.Item shouldGrow shouldShrink>
            <Text size="medium" color="secondary">
              Two passes a week beats one big rewrite. Pick a weak section and
              re-upload.
            </Text>
          </Flex.Item>
          <Flex.Item>
            <Flex gap="x-small" wrap="wrap">
              <Flex.Item>
                <Button
                  color="secondary"
                  href={`/cv/overview${persistQuery}`}
                  onClick={() => router.refresh()}
                >
                  Back to overview
                </Button>
              </Flex.Item>
              <Flex.Item>
                <Button color="primary" href={`/cv/new${persistQuery}`}>
                  Upload new revision
                </Button>
              </Flex.Item>
            </Flex>
          </Flex.Item>
        </Flex>
      </Zone>
    </ResultsShell>
  );
}
