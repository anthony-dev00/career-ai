"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Button,
  Heading,
  Text,
  TextInput,
  ScreenReaderContent,
} from "@instructure/ui";

import {
  CAREER_CLUSTERS,
  CAREER_CLUSTER_ROLES,
  CLUSTER_IMAGES,
  ROLE_IMAGE_MAP,
  type CareerCluster,
} from "@/types/simulations/data";
import { CreditBanner } from "@/components/credits/CreditBanner";
import { SimulationPreview } from "@/components/simulation/creation/SimulationPreview";
import { cn } from "@/lib/utils";
import type { SessionError } from "@/lib/session-errors";
import { parseSessionError } from "@/lib/session-errors";
import { SessionErrorDisplay } from "@/components/usage/SessionErrorDisplay";
import { ReturnToLesson } from "@/components/curriculum/shared/ReturnToLesson";
import { ModuleTourWrapper } from "@/components/tour/ModuleTourWrapper";

const CLUSTER_DESCRIPTIONS: Record<string, string> = {
  "Management & Business":
    "Craft strategic decisions, budgets, and stakeholder communications.",
  "Finance & Accounting":
    "Balance compliance, client advisory, and data integrity under pressure.",
  "Information Technology":
    "Respond to incidents, ship releases, and guide teammates through complex systems.",
  "Engineering & Technical":
    "Diagnose systems, coordinate crews, and capture precise technical data.",
  "Science & Health":
    "Navigate clinical protocols, ethical calls, and meticulous record keeping.",
  "Social Services & Education":
    "Blend empathy with documentation, referrals, and collaborative planning.",
  "Arts & Communication":
    "Translate briefs into compelling outputs while managing feedback loops.",
  "Healthcare Practitioners & Support":
    "Coordinate multidisciplinary care, triage updates, and policy adherence.",
  "Protective Services":
    "Prioritise safety assessments, reporting, and rapid tactical choices.",
  "Hospitality & Food Service":
    "Deliver memorable guest experiences while keeping operations seamless.",
  "Maintenance, Construction, & Skilled Trades":
    "Sequence work orders, safety checks, and stakeholder updates.",
  "Production & Manufacturing":
    "Balance throughput, quality, and workforce coordination in real time.",
  "Transportation & Material Moving":
    "Plan routes, track assets, and respond to service disruptions fast.",
  "Agriculture & Natural Resources":
    "Adapt to environmental data, regulations, and resource planning.",
  "Personal Services":
    "Tailor client care journeys with precise execution and follow-up.",
};

const ROLE_IMAGE_POOL = [
  "https://images.unsplash.com/photo-1521737604893-d14cc237f11d?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1483478550801-ceba5fe50e8e?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1545239351-1141bd82e8a6?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1520607162513-77705c0f0d4a?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1521737604893-ff8c5be2c1ad?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1521791055366-0d553872125f?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1521737604893-ff8c5be2c1ad?auto=format&fit=crop&w=1200&q=80",
  "https://images.unsplash.com/photo-1502772066658-30023d105c53?auto=format&fit=crop&w=1200&q=80",
];

/* ------------------------------------------------------------------ */
/*  Helpers                                                           */
/* ------------------------------------------------------------------ */

const hashString = (value: string) => {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
};

const getClusterImage = (cluster: CareerCluster) => {
  const fallback =
    ROLE_IMAGE_POOL[hashString(cluster) % ROLE_IMAGE_POOL.length];
  return CLUSTER_IMAGES[cluster] ?? fallback;
};

const getRoleImage = (role: string, cluster: CareerCluster) => {
  const roleImage = ROLE_IMAGE_MAP[cluster]?.[role];
  if (roleImage) return roleImage;
  const fallbackKey = `${cluster}-${role}`;
  return (
    CLUSTER_IMAGES[cluster] ??
    ROLE_IMAGE_POOL[hashString(fallbackKey) % ROLE_IMAGE_POOL.length]
  );
};

const normalizeImageSrc = (value: string | null | undefined): string | null => {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed.length) {
    return null;
  }
  if (trimmed.startsWith("/")) {
    return trimmed;
  }
  if (trimmed.startsWith("data:image/")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    // Ignore malformed image values and render text-only cards.
  }
  return null;
};

/* ------------------------------------------------------------------ */
/*  Search helpers                                                    */
/* ------------------------------------------------------------------ */

type SearchResult = {
  cluster: CareerCluster;
  role?: string;
  score: number;
};

export type ReadyMadeTemplateSummary = {
  id: string;
  cluster: string;
  role: string;
  variantIndex: number;
  name: string | null;
  description: string | null;
  goal: string | null;
  hasImage: boolean;
  imageUrl: string | null;
  version: number;
  updatedAt: string;
};

type ReadyMadeRoleSelection = {
  cluster: CareerCluster;
  role: string;
  templates: ReadyMadeTemplateSummary[];
};

type PendingSelection = {
  cluster: CareerCluster;
  role: string;
  mode: "ready-made" | "new";
  readyMadeId?: string;
  readyMadeName?: string | null;
  readyMadeDescription?: string | null;
  readyMadeImageUrl?: string | null;
};

const NEW_SIM_SELECTION_STORAGE_KEY = "work-sim:new-selection:v1";

const levenshteinDistance = (a: string, b: string) => {
  const matrix = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j += 1) {
    matrix[0][j] = j;
  }
  for (let i = 1; i <= a.length; i += 1) {
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost,
      );
    }
  }
  return matrix[a.length][b.length];
};

const fuzzyScore = (text: string, query: string) => {
  const target = text.toLowerCase();
  const needle = query.toLowerCase();
  if (!needle) return 0;

  const distance = levenshteinDistance(target, needle);
  const len = Math.max(target.length, needle.length);
  const similarity = len ? 1 - distance / len : 0;
  const containsBonus = target.includes(needle) ? 0.35 : 0;
  const prefixBonus = target.startsWith(needle) ? 0.2 : 0;
  const tokens = needle.split(/\s+/).filter(Boolean);
  const tokenBonus =
    tokens.length > 1
      ? tokens.reduce(
          (score, token) => score + (target.includes(token) ? 0.1 : 0),
          0,
        )
      : 0;

  return (similarity + containsBonus + prefixBonus + tokenBonus) * 100;
};

/* ------------------------------------------------------------------ */
/*  Component                                                         */
/* ------------------------------------------------------------------ */

type NewSimulationPageClientProps = {
  initialTemplates: ReadyMadeTemplateSummary[];
  initialError?: string | null;
};

export default function NewSimulationPageClient({
  initialTemplates,
  initialError = null,
}: NewSimulationPageClientProps) {
  const router = useRouter();
  const searchParams = useSearchParams();

  /* ---- curriculum context ---- */
  const fromLesson = searchParams.get("fromLesson");
  const isFromCurriculum =
    (fromLesson === "true" || fromLesson === "1") &&
    Boolean(searchParams.get("curriculumClassId")) &&
    Boolean(searchParams.get("curriculumLessonId"));

  /* ---- state ---- */
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<SessionError | null>(
    initialError ? { kind: "generic", message: initialError } : null,
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [readyMadeTemplates] = useState<ReadyMadeTemplateSummary[]>(
    initialTemplates,
  );
  const readyMadeLoading = false;
  const [activeFilter, setActiveFilter] = useState<CareerCluster | null>(null);
  const [expandedAccordion, setExpandedAccordion] =
    useState<CareerCluster | null>(null);
  const [pendingSelection, setPendingSelection] = useState<PendingSelection | null>(
    null,
  );
  const [pendingRoleSelection, setPendingRoleSelection] =
    useState<ReadyMadeRoleSelection | null>(null);
  const saveSelectionState = useCallback(
    (selection: { cluster?: CareerCluster | null; role?: string | null }) => {
      if (typeof window === "undefined") return;
      const payload = JSON.stringify({
        cluster: selection.cluster ?? null,
        role: selection.role ?? null,
      });
      window.localStorage.setItem(NEW_SIM_SELECTION_STORAGE_KEY, payload);
    },
    [],
  );

  const pillsRef = useRef<HTMLDivElement>(null);

  /* ---- derived ---- */
  const visibleClusters = useMemo(
    () =>
      activeFilter
        ? CAREER_CLUSTERS.filter((c) => c === activeFilter)
        : CAREER_CLUSTERS,
    [activeFilter],
  );

  const readyMadeTemplatesByRole = useMemo(() => {
    const map = new Map<string, ReadyMadeTemplateSummary[]>();
    readyMadeTemplates.forEach((template) => {
      const key = `${template.cluster}:::${template.role}`;
      const existing = map.get(key);
      if (existing) {
        existing.push(template);
      } else {
        map.set(key, [template]);
      }
    });
    map.forEach((templates) => {
      templates.sort((a, b) => a.variantIndex - b.variantIndex);
    });
    return map;
  }, [readyMadeTemplates]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const raw = window.localStorage.getItem(NEW_SIM_SELECTION_STORAGE_KEY);
    if (!raw) return;

    try {
      const parsed = JSON.parse(raw) as {
        cluster?: string | null;
        role?: string | null;
      };
      const cluster =
        typeof parsed.cluster === "string" &&
        CAREER_CLUSTERS.includes(parsed.cluster as CareerCluster)
          ? (parsed.cluster as CareerCluster)
          : null;

      if (cluster) {
        setActiveFilter(cluster);
      }

      if (cluster && typeof parsed.role === "string" && parsed.role.trim()) {
        const role = parsed.role.trim();
        if (CAREER_CLUSTER_ROLES[cluster]?.includes(role)) {
          setPendingRoleSelection({
            cluster,
            role,
            templates: readyMadeTemplatesByRole.get(`${cluster}:::${role}`) ?? [],
          });
        }
      }
    } catch {
      window.localStorage.removeItem(NEW_SIM_SELECTION_STORAGE_KEY);
    }
  }, [readyMadeTemplatesByRole]);

  const searchResults = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return [];

    const seen = new Set<string>();
    const results: SearchResult[] = [];

    CAREER_CLUSTERS.forEach((cluster) => {
      const clusterScore = fuzzyScore(cluster, query);
      const clusterKey = `${cluster}-cluster`;

      if (clusterScore > 25 && !seen.has(clusterKey)) {
        results.push({ cluster, score: clusterScore });
        seen.add(clusterKey);
      }

      CAREER_CLUSTER_ROLES[cluster].forEach((role) => {
        const roleScore = fuzzyScore(role, query);
        const combinedScore = roleScore * 1.1 + clusterScore * 0.35;
        if (combinedScore < 12) return;
        const key = `${cluster}-${role}`;
        if (!seen.has(key)) {
          results.push({ cluster, role, score: combinedScore });
          seen.add(key);
        }
      });
    });

    return results
      .sort((a, b) => b.score - a.score)
      .slice(0, results.length > 10 ? 15 : 10);
  }, [searchQuery]);

  /* ---- handlers ---- */
  const handleCreateSimulation = useCallback(
    async (selection: PendingSelection) => {
      if (isSubmitting) return;
      try {
        setIsSubmitting(true);
        setError(null);

        const body =
          selection.mode === "ready-made"
            ? {
                mode: "ready-made" as const,
                readyMadeId: selection.readyMadeId,
              }
            : {
                mode: "new" as const,
                cluster: selection.cluster,
                role: selection.role,
              };

        const response = await fetch("/api/simulations", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        });

        if (!response.ok) {
          const payload = await response.json().catch(() => ({}));
          const parsed = parseSessionError(response.status, payload);
          setError(parsed);
          return;
        }

        const payload: { id: string } = await response.json();
        const curriculumClassId = searchParams.get("curriculumClassId");
        const curriculumLessonId = searchParams.get("curriculumLessonId");
        const returnTo = searchParams.get("returnTo");
        if (curriculumClassId && curriculumLessonId) {
          sessionStorage.setItem(
            `curriculum:${payload.id}`,
            JSON.stringify({ curriculumClassId, curriculumLessonId, returnTo }),
          );
        }
        router.push(`/simulations/${payload.id}`);
      } catch (err) {
        const fallback: SessionError = {
          kind: "generic",
          message: err instanceof Error ? err.message : "Unexpected error occurred.",
        };
        setError(fallback);
      } finally {
        setIsSubmitting(false);
      }
    },
    [isSubmitting, router, searchParams],
  );

  const beginRoleSelection = useCallback(
    (cluster: CareerCluster, role: string) => {
      setError(null);
      setPendingSelection(null);
      saveSelectionState({ cluster, role });
      setPendingRoleSelection({
        cluster,
        role,
        templates: readyMadeTemplatesByRole.get(`${cluster}:::${role}`) ?? [],
      });
    },
    [readyMadeTemplatesByRole, saveSelectionState],
  );

  const chooseReadyMadeTemplate = useCallback(
    (selection: ReadyMadeRoleSelection, template: ReadyMadeTemplateSummary) => {
      setPendingSelection({
        cluster: selection.cluster,
        role: selection.role,
        mode: "ready-made",
        readyMadeId: template.id,
        readyMadeName: template.name,
        readyMadeDescription: template.description,
        readyMadeImageUrl: template.imageUrl,
      });
    },
    [],
  );

  const scrollPills = (direction: "left" | "right") => {
    if (!pillsRef.current) return;
    const amount = 300;
    pillsRef.current.scrollBy({
      left: direction === "left" ? -amount : amount,
      behavior: "smooth",
    });
  };
  const pendingRoleHeroImage = pendingRoleSelection
    ? normalizeImageSrc(
        getRoleImage(pendingRoleSelection.role, pendingRoleSelection.cluster),
      )
    : null;

  /* ---------------------------------------------------------------- */
  /*  RENDER                                                          */
  /* ---------------------------------------------------------------- */

  return (
    <div
      className="flex flex-col gap-6 rounded-2xl border border-slate-200 bg-white p-4 md:p-6"
      data-tour="simulations-header"
    >
      <CreditBanner />


      {pendingSelection ? (
        <SimulationPreview
          cluster={pendingSelection.cluster}
          role={pendingSelection.role}
          mode={pendingSelection.mode}
          simulationName={pendingSelection.readyMadeName}
          simulationContext={pendingSelection.readyMadeDescription}
          image={
            pendingSelection.mode === "ready-made" &&
            pendingSelection.readyMadeImageUrl
              ? pendingSelection.readyMadeImageUrl
              : getRoleImage(pendingSelection.role, pendingSelection.cluster)
          }
          clusterDescription={CLUSTER_DESCRIPTIONS[pendingSelection.cluster]}
          isSubmitting={isSubmitting}
          error={error}
          onConfirm={() => handleCreateSimulation(pendingSelection)}
          onCancel={() => setPendingSelection(null)}
        />
      ) : pendingRoleSelection ? (
        <div className="mx-auto w-full max-w-5xl rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-5">
          <div className="flex flex-col gap-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <Text weight="bold" size="small" color="brand">
                  Work Simulation Selection
                </Text>
                <Heading level="h2" as="h2" margin="x-small 0 0">
                  {pendingRoleSelection.role}
                </Heading>
                <Text size="small" color="secondary">
                  {pendingRoleSelection.cluster}
                </Text>
              </div>
              <Button
                size="small"
                color="secondary"
                onClick={() => {
                  saveSelectionState({
                    cluster: pendingRoleSelection.cluster,
                    role: null,
                  });
                  setPendingRoleSelection(null);
                  setError(null);
                }}
              >
                Back to roles
              </Button>
            </div>

            <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
              <div className="relative h-45 w-full sm:h-55">
                {pendingRoleHeroImage ? (
                  <Image
                    src={pendingRoleHeroImage}
                    alt={`${pendingRoleSelection.role} role visual`}
                    fill
                    sizes="(min-width: 1024px) 960px, 100vw"
                    className="object-cover"
                  />
                ) : null}
                <div className="absolute inset-0 bg-linear-to-t from-slate-900/70 via-slate-900/10 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-4 sm:p-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-white/85">
                    {pendingRoleSelection.cluster}
                  </p>
                  <p className="mt-1 max-w-2xl text-sm text-white/95">
                    {CLUSTER_DESCRIPTIONS[pendingRoleSelection.cluster]}
                  </p>
                </div>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {pendingRoleSelection.templates.map((template) => {
                const templateImageSrc = normalizeImageSrc(
                  template.imageUrl ??
                    getRoleImage(
                      pendingRoleSelection.role,
                      pendingRoleSelection.cluster,
                    ),
                );
                return (
                  <button
                    key={template.id}
                    type="button"
                    onClick={() =>
                      chooseReadyMadeTemplate(pendingRoleSelection, template)
                    }
                    disabled={isSubmitting}
                    className="group flex min-h-47 flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50/50 text-left transition hover:border-[#335DD3]/30 hover:bg-white hover:shadow-sm disabled:opacity-60"
                  >
                    <div className="relative h-28 w-full bg-slate-100">
                      {templateImageSrc ? (
                        <Image
                          src={templateImageSrc}
                          alt={`${template.name ?? pendingRoleSelection.role} preview`}
                          fill
                          sizes="(min-width: 1024px) 320px, (min-width: 640px) 50vw, 100vw"
                          className="object-cover"
                        />
                      ) : null}
                    </div>
                    <div className="min-w-0 space-y-2">
                      <div className="flex flex-wrap items-center gap-2 px-4 pt-4">
                        <span className="rounded-full bg-[#335DD3]/10 px-2.5 py-1 text-[11px] font-semibold text-[#335DD3]">
                          Scenario {template.variantIndex}
                        </span>
                        <span className="text-xs font-medium text-slate-400">
                          v{template.version}
                        </span>
                        {template.hasImage ? (
                          <span className="rounded-full bg-emerald-100 px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                            Image
                          </span>
                        ) : null}
                      </div>
                      <p className="px-4 text-sm font-semibold leading-snug text-slate-900">
                        {template.name?.trim() ||
                          `${pendingRoleSelection.role} simulation ${template.variantIndex}`}
                      </p>
                      <p className="px-4 text-sm leading-relaxed text-slate-600">
                        {template.description?.trim() ||
                          "Practice a realistic work simulation for this role."}
                      </p>
                    </div>
                    <span className="mt-auto px-4 pb-4 pt-4 text-xs font-semibold text-[#335DD3] transition group-hover:translate-x-0.5">
                      Select →
                    </span>
                  </button>
                );
              })}

              <button
                type="button"
                aria-label="Generate New Simulation"
                onClick={() =>
                  setPendingSelection({
                    cluster: pendingRoleSelection.cluster,
                    role: pendingRoleSelection.role,
                    mode: "new",
                  })
                }
                disabled={isSubmitting}
                className="group flex min-h-47 flex-col items-center justify-center rounded-xl border border-dashed border-[#335DD3]/45 bg-white p-4 text-center transition hover:border-[#335DD3] hover:bg-[#335DD3]/5 hover:shadow-sm disabled:opacity-60"
              >
                <span className="grid h-10 w-10 place-items-center rounded-full bg-[#335DD3]/10 text-2xl leading-none text-[#335DD3]">
                  +
                </span>
                <p className="mt-4 text-sm font-semibold text-slate-900">
                  Generate New Simulation
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Create a custom simulation for this role.
                </p>
              </button>
            </div>

            {readyMadeLoading ? (
              <Text size="x-small" color="secondary">
                Loading available simulations...
              </Text>
            ) : null}
          </div>
        </div>
      ) : (
        <>
          
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div className="space-y-1">
                <Heading level="h2" as="h2" margin="0">
                  Start Your Practice
                </Heading>
                <Text size="small" color="secondary">
                  Choose a career cluster and job role to view available
                  simulations and generate a new one.
                </Text>
              </div>
              <div className="flex items-center gap-3">
                {isFromCurriculum && <ReturnToLesson />}
                <div className="w-full sm:w-80">
                  <TextInput
                    type="search"
                    renderLabel={<ScreenReaderContent>Search clusters or roles</ScreenReaderContent>}
                    value={searchQuery}
                    onChange={(_, value) => setSearchQuery(value)}
                    placeholder="Search clusters or roles..."
                    renderAfterInput={
                      searchQuery ? (
                        <Button
                          size="small"
                          withBackground={false}
                          onClick={() => setSearchQuery("")}
                        >
                          Clear
                        </Button>
                      ) : null
                    }
                  />
                </div>
              </div>
            </div>
            <div
              className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:flex-row sm:items-center sm:justify-between"
              data-tour="simulation-list"
            >
              <Text weight="bold" size="small" color="brand">
                Step 1: Select Role
              </Text>
              <Text size="small" color="secondary">
                {readyMadeLoading
                  ? "Loading simulation library..."
                  : `${new Set(readyMadeTemplates.map((template) => `${template.cluster}:::${template.role}`)).size} roles • ${readyMadeTemplates.length} simulations available`}
              </Text>
            </div>
          </div>

          
          <hr className="border-slate-100" />

          
          <div className="flex items-center gap-2">
            <Button
              size="small"
              withBackground={false}
              onClick={() => scrollPills("left")}
              renderIcon={
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                </svg>
              }
            >
              <ScreenReaderContent>Scroll categories left</ScreenReaderContent>
            </Button>

            <div
              ref={pillsRef}
              className="flex flex-1 items-stretch gap-2 overflow-x-auto scrollbar-none"
            >
              <Button
                size="small"
                color={activeFilter === null ? "primary" : "secondary"}
                className="flex-shrink-0"
                onClick={() => {
                  setActiveFilter(null);
                  saveSelectionState({ cluster: null, role: null });
                }}
              >
                <span className="whitespace-nowrap">All Categories</span>
              </Button>
              {CAREER_CLUSTERS.map((cluster) => (
                <Button
                  key={cluster}
                  size="small"
                  color={activeFilter === cluster ? "primary" : "secondary"}
                  className="flex-shrink-0"
                  onClick={() => {
                    const next = activeFilter === cluster ? null : cluster;
                    setActiveFilter(next);
                    saveSelectionState({ cluster: next, role: null });
                  }}
                >
                  <span className="whitespace-nowrap">{cluster}</span>
                </Button>
              ))}
            </div>

            <Button
              size="small"
              withBackground={false}
              onClick={() => scrollPills("right")}
              renderIcon={
                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              }
            >
              <ScreenReaderContent>Scroll categories right</ScreenReaderContent>
            </Button>
          </div>

          
          <hr className="border-slate-100" />

          
          <SessionErrorDisplay error={error} />

          
          {searchQuery.trim() ? (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <Heading level="h3" as="h3" margin="0">
                  Results for &ldquo;{searchQuery.trim()}&rdquo;
                </Heading>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-500">
                  {searchResults.length} results
                </span>
              </div>
              {searchResults.length ? (
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {searchResults.map(({ cluster, role }) => {
                    const image = role
                      ? getRoleImage(role, cluster)
                      : getClusterImage(cluster);
                    const imageSrc = normalizeImageSrc(image);
                    const readyMadeCount = role
                      ? (readyMadeTemplatesByRole.get(`${cluster}:::${role}`)?.length ?? 0)
                      : 0;
                    return (
                      <button
                        key={`${cluster}-${role ?? "cluster"}`}
                        type="button"
                        onClick={() => {
                          if (role) {
                            beginRoleSelection(cluster, role);
                          } else {
                            setActiveFilter(cluster);
                            saveSelectionState({ cluster, role: null });
                            setSearchQuery("");
                          }
                        }}
                        className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white text-left transition hover:shadow-md"
                      >
                        <div className="relative h-37 w-full bg-slate-100">
                          {imageSrc ? (
                            <Image
                              src={imageSrc}
                              alt={`${role ?? cluster} visual`}
                              fill
                              sizes="240px"
                              className="object-cover transition duration-300 group-hover:scale-105"
                            />
                          ) : null}
                        </div>
                        <div className="flex flex-1 flex-col gap-3 p-4">
                          <p className="text-xs font-medium text-slate-400">
                            {cluster}
                          </p>
                          <p className="text-sm font-semibold text-slate-900">
                            {role ?? "View all roles"}
                          </p>
                          {role ? (
                            <p className="text-xs text-slate-500">
                              {readyMadeCount > 0
                                ? `${readyMadeCount} scenario${readyMadeCount === 1 ? "" : "s"} available`
                                : readyMadeLoading
                                  ? "Loading simulations..."
                                  : "No saved simulations yet"}
                            </p>
                          ) : null}
                          <span className="mt-auto inline-flex w-full items-center justify-center rounded-lg bg-[#335DD3] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#2a4fba]">
                            {role ? "View Simulations" : "Open Cluster"}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl bg-slate-50 px-4 py-3">
                  <Text size="small" color="secondary">
                    No close matches yet. Try another keyword.
                  </Text>
                </div>
              )}
            </section>
          ) : (
            /* ---- Two-column layout: Main content + Sidebar ---- */
            <div
              className="flex flex-col gap-6 lg:flex-row"
              data-tour="simulation-scenarios"
            >
              <div className="min-w-0 flex-1 space-y-0">
                {/* Selected Category label */}
                <div className="mb-4 flex items-center gap-2 text-base">
                  <Text weight="bold">Selected Category:</Text>
                  <Text weight="bold" color="brand">{activeFilter ?? "All"}</Text>
                </div>
                <hr className="mb-6 border-slate-100" />

                {visibleClusters.map((cluster, idx) => {
                  const roles = CAREER_CLUSTER_ROLES[cluster];
                  return (
                    <div key={cluster}>
                      {/* Cluster heading */}
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="h-6 w-1.5 rounded-full bg-[#335DD3]" />
                          <Heading level="h3" as="h3" margin="0">
                            {cluster}
                          </Heading>
                          <Text color="secondary">({roles.length})</Text>
                        </div>
                        <Button
                          size="small"
                          color="secondary"
                          onClick={() => {
                            const next = activeFilter === cluster ? null : cluster;
                            setActiveFilter(next);
                            saveSelectionState({ cluster: next, role: null });
                          }}
                        >
                          View All
                        </Button>
                      </div>

                      {/* Role cards — 3 per row */}
                      <div className="mt-4 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
                        {roles
                          .slice(0, activeFilter ? undefined : 3)
                          .map((role) => {
                            const image = getRoleImage(role, cluster);
                            const imageSrc = normalizeImageSrc(image);
                            const readyMadeCount =
                              readyMadeTemplatesByRole.get(`${cluster}:::${role}`)?.length ?? 0;
                            return (
                              <div
                                key={role}
                                className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:shadow-md"
                              >
                                <div className="relative h-37 w-full bg-slate-100">
                                  {imageSrc ? (
                                    <Image
                                      src={imageSrc}
                                      alt={`${role} visual`}
                                      fill
                                      sizes="(min-width: 1024px) 240px, (min-width: 640px) 50vw, 100vw"
                                      className="object-cover transition duration-500 group-hover:scale-105"
                                    />
                                  ) : null}
                                </div>
                                <div className="flex flex-1 flex-col p-4">
                                  <Text weight="bold" size="small">
                                    {role}
                                  </Text>
                                  <div className="mt-2">
                                    <Text size="x-small" color="secondary">
                                      {readyMadeCount > 0
                                        ? `${readyMadeCount} scenario${readyMadeCount === 1 ? "" : "s"} available`
                                        : readyMadeLoading
                                          ? "Loading simulations..."
                                          : "No saved simulations yet"}
                                    </Text>
                                  </div>
                                  <div className="mt-auto pt-3">
                                    <Button
                                      color="primary"
                                      display="block"
                                      interaction={isSubmitting ? "disabled" : "enabled"}
                                      onClick={() => beginRoleSelection(cluster, role)}
                                    >
                                      {isSubmitting ? "Starting..." : "View Simulations"}
                                    </Button>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                      </div>

                      {/* Divider between clusters */}
                      {idx < visibleClusters.length - 1 && (
                        <hr className="my-6 border-slate-100" />
                      )}
                    </div>
                  );
                })}
              </div>

              
              <aside className="hidden w-[320px] shrink-0 lg:block self-start sticky top-8">
                <div className="flex flex-col gap-5 rounded-xl bg-[#f1f5f9] p-4">
                  {/* Header */}
                  <Heading level="h3" as="h3" margin="0">
                    Categories and Options
                  </Heading>

                  {/* Divider */}
                  <hr className="border-slate-200" />

                  {/* Accordion list */}
                  <div className="flex flex-col gap-3 max-h-[calc(100vh-220px)] overflow-y-auto scrollbar-none pr-1">
                    {CAREER_CLUSTERS.map((cluster) => {
                      const isExpanded = expandedAccordion === cluster;
                      const roles = CAREER_CLUSTER_ROLES[cluster];
                      return (
                        <div key={cluster} className="flex flex-col gap-4">
                          {/* Category header */}
                          <Button
                            display="block"
                            color="secondary"
                            textAlign="start"
                            onClick={() => setExpandedAccordion(isExpanded ? null : cluster)}
                            renderIcon={
                              <svg
                                className={cn(
                                  "h-5 w-5 shrink-0 transition-transform duration-200",
                                  isExpanded && "rotate-180",
                                )}
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth={2.5}
                              >
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                              </svg>
                            }
                          >
                            {cluster}
                          </Button>

                          {/* Expanded role list */}
                          {isExpanded && (
                            <div className="flex flex-col gap-0 rounded-lg bg-[#f8fafc] p-3">
                              {roles.map((role) => {
                                const readyMadeCount =
                                  readyMadeTemplatesByRole.get(`${cluster}:::${role}`)?.length ?? 0;
                                return (
                                  <Button
                                    key={role}
                                    display="block"
                                    withBackground={false}
                                    textAlign="start"
                                    interaction={isSubmitting ? "disabled" : "enabled"}
                                    onClick={() => beginRoleSelection(cluster, role)}
                                  >
                                    <span className="inline-flex w-full items-center justify-between gap-3">
                                      <span>{role}</span>
                                      <span className="text-xs font-semibold text-slate-400">
                                        {readyMadeCount}
                                      </span>
                                    </span>
                                  </Button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </aside>
            </div>
          )}
        </>
      )}
      <ModuleTourWrapper moduleId="simulation" enabled={true} />
    </div>
  );
}
