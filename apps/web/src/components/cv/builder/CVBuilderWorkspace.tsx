"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CvBuilderSuggestionResponseEnvelope } from "@thorneai/types/cv";
import type { CVData } from "@/types/cv";
import { normalizeCv } from "@thorneai/templates";
import { cvRegistry } from "@thorneai/templates";
import type { CvTemplateMeta, NormalizedCvDocument } from "@thorneai/types/cv";
import {
  CheckCircle2,
  FileOutput,
  Loader2,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Undo2,
} from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import type { ImperativePanelHandle } from "react-resizable-panels";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "@/components/ui/resizable";
import { cn } from "@/lib/utils";
import type { PartialCVAnalysisResponse } from "@/types/cv";
import {
  clearBuilderSectionUndo,
  clearBuilderSectionUndoForSession,
  listBuilderSectionUndoSections,
  loadBuilderDraft,
  loadBuilderSectionUndo,
  markLatestBuilderSuggestionRunReverted,
  saveBuilderDraft,
  saveBuilderSectionUndo,
  saveBuilderSuggestionRun,
} from "@/lib/cv/builderDraft";
import { updateBuilderHistory } from "@/lib/cv/builderHistory";
import {
  applyBuilderSuggestionResponse,
  buildBuilderSuggestionRequest,
  getBuilderSuggestionResponseSchema,
  getSectionSnapshot,
  hasSuggestableTargets,
  replaceSectionSnapshot,
} from "@/lib/cv/builderSuggestions";
import { CVBuilderForm } from "./CVBuilderForm";
import {
  CVBuilderSectionNav,
  type BuilderSectionId,
  type BuilderSectionMeta,
} from "./CVBuilderSectionNav";
import { CVBuilderTemplatePanel } from "./CVBuilderTemplatePanel";
import { readResponseError } from "./responseError";

interface CVBuilderWorkspaceProps {
  sessionId: string;
  initialCvData: CVData | null | undefined;
  analysisData: PartialCVAnalysisResponse | null;
  fileName: string;
}

interface CvPreviewResponse {
  templateId: string;
  docId: string;
  previewUrl: string;
}

const TEMPLATE_OPTIONS: CvTemplateMeta[] = Object.values(cvRegistry).map(
  (entry) => entry.meta,
);

function isFilledString(value: string | null | undefined): boolean {
  return Boolean(value && value.trim().length > 0);
}

function isFilledList(value: string[] | null | undefined): boolean {
  return Array.isArray(value) && value.some((item) => item.trim().length > 0);
}

function toPercent(completed: number, total: number): number {
  if (total <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((completed / total) * 100)));
}

function averagePercent(percentages: number[]): number {
  if (percentages.length === 0) return 0;
  const total = percentages.reduce((sum, value) => sum + value, 0);
  return Math.max(0, Math.min(100, Math.round(total / percentages.length)));
}

function deriveSectionMeta(doc: NormalizedCvDocument): BuilderSectionMeta[] {
  const contactChecks = [
    isFilledString(doc.contact_information.full_name),
    isFilledString(doc.contact_information.email),
    isFilledString(doc.contact_information.phone),
    isFilledString(doc.contact_information.city),
    isFilledString(doc.contact_information.state),
    isFilledString(doc.contact_information.country),
    isFilledString(doc.contact_information.linkedin_url),
    isFilledString(doc.contact_information.github_url),
  ];
  const contactPercent = toPercent(
    contactChecks.filter(Boolean).length,
    contactChecks.length,
  );

  const summaryChecks = [
    isFilledString(doc.professional_summary.summary_text),
    doc.professional_summary.key_highlights.length >= 1,
    doc.professional_summary.key_highlights.length >= 2,
  ];
  const summaryPercent = toPercent(
    summaryChecks.filter(Boolean).length,
    summaryChecks.length,
  );

  const experiencePercent = averagePercent(
    doc.work_experience.map((entry) =>
      toPercent(
        [
          isFilledString(entry.title),
          isFilledString(entry.company),
          isFilledString(entry.start_date) || isFilledString(entry.end_date),
          isFilledList(entry.responsibilities),
          isFilledList(entry.technologies),
        ].filter(Boolean).length,
        5,
      ),
    ),
  );

  const educationPercent = averagePercent(
    doc.education.map((entry) =>
      toPercent(
        [
          isFilledString(entry.institution),
          isFilledString(entry.degree),
          isFilledString(entry.start_date) || isFilledString(entry.end_date),
          isFilledList(entry.relevant_coursework) || isFilledList(entry.honors),
        ].filter(Boolean).length,
        4,
      ),
    ),
  );

  const skillsChecks = [
    isFilledList(doc.technical_skills.programming_languages),
    isFilledList(doc.technical_skills.frameworks),
    isFilledList(doc.technical_skills.databases),
    isFilledList(doc.technical_skills.tools),
    isFilledList(doc.soft_skills.communication),
    isFilledList(doc.soft_skills.teamwork),
  ];
  const skillsPercent = toPercent(
    skillsChecks.filter(Boolean).length,
    skillsChecks.length,
  );

  const projectsPercent = averagePercent(
    doc.projects.map((entry) =>
      toPercent(
        [
          isFilledString(entry.name),
          isFilledString(entry.role),
          isFilledString(entry.url),
          isFilledList(entry.features),
          isFilledList(entry.technologies),
        ].filter(Boolean).length,
        5,
      ),
    ),
  );

  const certificationsPercent = averagePercent(
    doc.certifications.map((entry) =>
      toPercent(
        [
          isFilledString(entry.name),
          isFilledString(entry.issuer),
          isFilledString(entry.issue_date) || isFilledString(entry.expiry_date),
          isFilledString(entry.credential_id) || isFilledString(entry.verification_url),
        ].filter(Boolean).length,
        4,
      ),
    ),
  );

  const languagesPercent = averagePercent(
    doc.languages.map((entry) =>
      toPercent(
        [
          isFilledString(entry.language),
          isFilledString(entry.proficiency),
          isFilledString(entry.certification),
        ].filter(Boolean).length,
        3,
      ),
    ),
  );

  const achievementsPercent = averagePercent(
    doc.achievements.map((entry) =>
      toPercent(
        [
          isFilledString(entry.title),
          isFilledString(entry.description),
          isFilledString(entry.date) || isFilledString(entry.issuer),
        ].filter(Boolean).length,
        3,
      ),
    ),
  );

  const publicationsPercent = averagePercent(
    doc.publications.map((entry) =>
      toPercent(
        [
          isFilledString(entry.title),
          isFilledString(entry.publication),
          isFilledList(entry.authors),
          isFilledString(entry.date) || isFilledString(entry.url),
        ].filter(Boolean).length,
        4,
      ),
    ),
  );

  const volunteerPercent = averagePercent(
    doc.volunteer_experience.map((entry) =>
      toPercent(
        [
          isFilledString(entry.organization),
          isFilledString(entry.role),
          isFilledString(entry.start_date) || isFilledString(entry.end_date),
          isFilledList(entry.description),
        ].filter(Boolean).length,
        4,
      ),
    ),
  );

  const referencesPercent = averagePercent(
    doc.references.map((entry) =>
      toPercent(
        [
          isFilledString(entry.name),
          isFilledString(entry.title) || isFilledString(entry.company),
          isFilledString(entry.email) || isFilledString(entry.phone),
        ].filter(Boolean).length,
        3,
      ),
    ),
  );

  const additionalPercent = averagePercent(
    doc.additional_sections.map((entry) =>
      toPercent(
        [
          isFilledString(entry.section_name),
          isFilledString(entry.content) || entry.structured_items.length > 0,
        ].filter(Boolean).length,
        2,
      ),
    ),
  );

  return [
    {
      id: "contact",
      label: "Contact",
      completed: contactPercent === 100,
      itemCount: [doc.contact_information.email, doc.contact_information.phone].filter(Boolean).length,
      completionPercent: contactPercent,
    },
    {
      id: "summary",
      label: "Summary",
      completed: summaryPercent === 100,
      itemCount: doc.professional_summary.key_highlights.length,
      completionPercent: summaryPercent,
    },
    {
      id: "experience",
      label: "Experience",
      completed: experiencePercent === 100,
      itemCount: doc.work_experience.length,
      completionPercent: experiencePercent,
    },
    {
      id: "education",
      label: "Education",
      completed: educationPercent === 100,
      itemCount: doc.education.length,
      completionPercent: educationPercent,
    },
    {
      id: "skills",
      label: "Skills",
      completed: skillsPercent === 100,
      itemCount:
        doc.technical_skills.programming_languages.length +
        doc.technical_skills.frameworks.length +
        doc.soft_skills.communication.length,
      completionPercent: skillsPercent,
    },
    {
      id: "projects",
      label: "Projects",
      completed: projectsPercent === 100,
      itemCount: doc.projects.length,
      completionPercent: projectsPercent,
    },
    {
      id: "certifications",
      label: "Certifications",
      completed: certificationsPercent === 100,
      itemCount: doc.certifications.length,
      completionPercent: certificationsPercent,
    },
    {
      id: "languages",
      label: "Languages",
      completed: languagesPercent === 100,
      itemCount: doc.languages.length,
      completionPercent: languagesPercent,
    },
    {
      id: "achievements",
      label: "Achievements",
      completed: achievementsPercent === 100,
      itemCount: doc.achievements.length,
      completionPercent: achievementsPercent,
    },
    {
      id: "publications",
      label: "Publications",
      completed: publicationsPercent === 100,
      itemCount: doc.publications.length,
      completionPercent: publicationsPercent,
    },
    {
      id: "volunteer",
      label: "Volunteer",
      completed: volunteerPercent === 100,
      itemCount: doc.volunteer_experience.length,
      completionPercent: volunteerPercent,
    },
    {
      id: "references",
      label: "References",
      completed: referencesPercent === 100,
      itemCount: doc.references.length,
      completionPercent: referencesPercent,
    },
    {
      id: "additional",
      label: "Additional",
      completed: additionalPercent === 100,
      itemCount: doc.additional_sections.length,
      completionPercent: additionalPercent,
    },
  ];
}

export function CVBuilderWorkspace({
  sessionId,
  initialCvData,
  analysisData,
  fileName,
}: CVBuilderWorkspaceProps) {
  const isMobile = useIsMobile();
  const initialTemplateId = TEMPLATE_OPTIONS[0]?.id ?? "1";
  const baseDoc = useMemo(
    () => normalizeCv((initialCvData ?? {}) as unknown),
    [initialCvData],
  );
  const [selectedTemplateId, setSelectedTemplateId] = useState(
    initialTemplateId,
  );
  const [doc, setDoc] = useState<NormalizedCvDocument>(baseDoc);
  const [activeSection, setActiveSection] = useState<BuilderSectionId>("contact");
  const [isTemplatePanelCollapsed, setIsTemplatePanelCollapsed] = useState(false);
  const [isSectionNavCollapsed, setIsSectionNavCollapsed] = useState(false);
  const [isDraftHydrated, setIsDraftHydrated] = useState(false);
  const [isSuggestingSection, setIsSuggestingSection] =
    useState<BuilderSectionId | null>(null);
  const [suggestionError, setSuggestionError] = useState<string | null>(null);
  const [undoAvailability, setUndoAvailability] = useState<
    Partial<Record<BuilderSectionId, boolean>>
  >({});
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewFrameHeight, setPreviewFrameHeight] = useState(1120);
  const [previewPageCount, setPreviewPageCount] = useState<number>(1);
  const [previewOrigin, setPreviewOrigin] = useState<string | null>(null);
  const templatePanelRef = useRef<ImperativePanelHandle | null>(null);
  const previewRequestIdRef = useRef(0);
  const suggestAbortRef = useRef<AbortController | null>(null);

  const sectionMeta = useMemo(() => deriveSectionMeta(doc), [doc]);
  const completionPercent = useMemo(() => {
    const total = sectionMeta.length;
    if (!total) return 0;
    const completed = sectionMeta.filter((section) => section.completed).length;
    return Math.round((completed / total) * 100);
  }, [sectionMeta]);

  useEffect(() => {
    let cancelled = false;
    setIsDraftHydrated(false);
    setSuggestionError(null);

    const hydrate = async () => {
      try {
        const [draft, undoSections] = await Promise.all([
          loadBuilderDraft(sessionId, initialTemplateId),
          listBuilderSectionUndoSections(sessionId),
        ]);
        if (cancelled) {
          return;
        }

        setDoc(draft ?? baseDoc);
        setUndoAvailability(
          undoSections.reduce<Partial<Record<BuilderSectionId, boolean>>>(
            (state, sectionId) => {
              state[sectionId] = true;
              return state;
            },
            {},
          ),
        );
      } catch {
        if (cancelled) {
          return;
        }
        setDoc(baseDoc);
        setUndoAvailability({});
      } finally {
        if (!cancelled) {
          setIsDraftHydrated(true);
        }
      }
    };

    void hydrate();

    return () => {
      cancelled = true;
    };
  }, [baseDoc, initialTemplateId, sessionId]);

  useEffect(() => {
    return () => {
      suggestAbortRef.current?.abort();
      suggestAbortRef.current = null;
    };
  }, []);

  const sectionCompletionRecord = useMemo(
    () =>
      Object.fromEntries(
        sectionMeta.map((s) => [s.id, s.completionPercent]),
      ),
    [sectionMeta],
  );

  // Persist draft (doc + metadata) debounced 750ms after hydration.
  // Dual-writes to Dexie + POSTs to /api/cv-builder/drafts, so we coalesce
  // rapid keystrokes to avoid one network round-trip per character.
  useEffect(() => {
    if (!isDraftHydrated) {
      return;
    }

    const id = setTimeout(() => {
      void saveBuilderDraft(sessionId, doc, {
        templateId: selectedTemplateId,
        title: fileName,
        sectionCompletion: sectionCompletionRecord,
      });
    }, 750);
    return () => clearTimeout(id);
  }, [
    doc,
    fileName,
    isDraftHydrated,
    sectionCompletionRecord,
    selectedTemplateId,
    sessionId,
  ]);

  // Persist template change to Dexie immediately after hydration (template
  // switches are infrequent). The debounced `saveBuilderDraft` autosave above
  // already POSTs the new templateId to the backend, so we only mirror the
  // change locally here to avoid duplicate network writes.
  useEffect(() => {
    if (!isDraftHydrated) return;
    void updateBuilderHistory(
      sessionId,
      { templateId: selectedTemplateId },
      { localOnly: true },
    );
  }, [isDraftHydrated, selectedTemplateId, sessionId]);

  // Persist section completion to Dexie (debounced 750ms) after hydration.
  // The debounced `saveBuilderDraft` autosave already POSTs sectionCompletion
  // to the backend on the same trigger, so this update is local-only.
  useEffect(() => {
    if (!isDraftHydrated) return;
    const id = setTimeout(() => {
      void updateBuilderHistory(
        sessionId,
        { sectionCompletion: sectionCompletionRecord },
        { localOnly: true },
      );
    }, 750);
    return () => clearTimeout(id);
  }, [isDraftHydrated, sectionCompletionRecord, sessionId]);

  const handleDocChange = useCallback(
    (updater: (current: NormalizedCvDocument) => NormalizedCvDocument) => {
      setDoc((current) => updater(current));
    },
    [],
  );

  const activeSectionLabel =
    sectionMeta.find((section) => section.id === activeSection)?.label ??
    activeSection;
  const canSuggestActiveSection = useMemo(
    () => hasSuggestableTargets(doc, analysisData, activeSection),
    [activeSection, analysisData, doc],
  );

  const handleSuggestSection = useCallback(async () => {
    if (!canSuggestActiveSection) {
      setSuggestionError(`No ${activeSectionLabel.toLowerCase()} entries are ready for AI suggestions.`);
      return;
    }

    suggestAbortRef.current?.abort();
    const abortController = new AbortController();
    suggestAbortRef.current = abortController;

    setIsSuggestingSection(activeSection);
    setSuggestionError(null);

    const sectionSnapshot = getSectionSnapshot(doc, activeSection);
    const requestPayload = buildBuilderSuggestionRequest(
      activeSection,
      sessionId,
      doc,
      analysisData,
    );

    try {
      const response = await fetch(`/api/cv/builder/suggest/${activeSection}`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestPayload),
        signal: abortController.signal,
      });

      if (!response.ok) {
        const detail = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(
          detail?.error ??
            `Failed to generate ${activeSectionLabel.toLowerCase()} suggestion.`,
        );
      }

      const payload = await response.json().catch(() => null);
      const parsed = getBuilderSuggestionResponseSchema(activeSection).safeParse(
        payload,
      );
      if (!parsed.success) {
        throw new Error(
          parsed.error.issues[0]?.message ??
            `Failed to parse ${activeSectionLabel.toLowerCase()} suggestion.`,
        );
      }

      await Promise.all([
        saveBuilderSuggestionRun(
          sessionId,
          parsed.data as CvBuilderSuggestionResponseEnvelope,
        ),
        saveBuilderSectionUndo(
          sessionId,
          activeSection,
          sectionSnapshot,
          parsed.data.runId,
        ),
      ]);

      setUndoAvailability((current) => ({
        ...current,
        [activeSection]: true,
      }));
      setDoc((current) => applyBuilderSuggestionResponse(current, parsed.data));
    } catch (error) {
      if ((error as Error).name === "AbortError") {
        return;
      }
      setSuggestionError(
        error instanceof Error
          ? error.message
          : `Failed to generate ${activeSectionLabel.toLowerCase()} suggestion.`,
      );
    } finally {
      setIsSuggestingSection(null);
      if (suggestAbortRef.current === abortController) {
        suggestAbortRef.current = null;
      }
    }
  }, [
    activeSection,
    activeSectionLabel,
    analysisData,
    canSuggestActiveSection,
    doc,
    sessionId,
  ]);

  const handleRevertSection = useCallback(async () => {
    suggestAbortRef.current?.abort();
    setSuggestionError(null);

    const undoRecord = await loadBuilderSectionUndo(sessionId, activeSection);
    if (!undoRecord) {
      return;
    }

    setDoc((current) =>
      replaceSectionSnapshot(current, activeSection, undoRecord.snapshot),
    );
    setUndoAvailability((current) => ({
      ...current,
      [activeSection]: false,
    }));

    await Promise.all([
      clearBuilderSectionUndo(sessionId, activeSection),
      markLatestBuilderSuggestionRunReverted(sessionId, activeSection),
    ]);
  }, [activeSection, sessionId]);

  const handleGenerate = useCallback(async () => {
    setIsGenerating(true);
    setGenerationError(null);

    try {
      const response = await fetch("/api/cv/pdf", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          templateId: selectedTemplateId,
          doc,
          fileName: `${fileName.replace(/\.pdf$/i, "")}-template-${selectedTemplateId}.pdf`,
        }),
      });

      if (!response.ok) {
        throw new Error(
          await readResponseError(response, "PDF generation failed."),
        );
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${fileName.replace(/\.pdf$/i, "")}-template-${selectedTemplateId}.pdf`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      setGenerationError(error instanceof Error ? error.message : "Failed to generate PDF.");
    } finally {
      setIsGenerating(false);
    }
  }, [doc, fileName, selectedTemplateId]);

  const requestPreview = useCallback(
    async (payloadDoc: NormalizedCvDocument, templateId: string) => {
      const requestId = ++previewRequestIdRef.current;
      setIsPreviewLoading(true);
      setPreviewError(null);

      try {
        const response = await fetch("/api/cv/preview", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            templateId,
            doc: payloadDoc,
          }),
        });

        if (!response.ok) {
          throw new Error(
            await readResponseError(response, "Preview generation failed."),
          );
        }

        const payload = (await response.json()) as CvPreviewResponse;
        if (requestId !== previewRequestIdRef.current) {
          return;
        }

        setPreviewUrl(payload.previewUrl);
        setPreviewPageCount(1);
        try {
          setPreviewOrigin(new URL(payload.previewUrl).origin);
        } catch {
          setPreviewOrigin(null);
        }
      } catch (error) {
        if (requestId !== previewRequestIdRef.current) {
          return;
        }

        setPreviewUrl(null);
        setPreviewPageCount(1);
        setPreviewError(
          error instanceof Error
            ? error.message
            : "Failed to render template preview.",
        );
      } finally {
        if (requestId === previewRequestIdRef.current) {
          setIsPreviewLoading(false);
        }
      }
    },
    [],
  );

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (previewOrigin && event.origin !== previewOrigin) {
        return;
      }
      if (!event.data || typeof event.data !== "object") {
        return;
      }
      const data = event.data as {
        type?: string;
        height?: unknown;
        pageCount?: unknown;
      };
      if (data.type !== "thorne-cv-preview-height") {
        return;
      }
      const height = Number(data.height);
      if (!Number.isFinite(height)) {
        return;
      }
      const clamped = Math.max(680, Math.min(6000, Math.round(height)));
      setPreviewFrameHeight((current) => {
        if (Math.abs(current - clamped) <= 1) {
          return current;
        }
        return clamped;
      });
      const pageCount = Number(data.pageCount);
      if (Number.isFinite(pageCount) && pageCount > 0) {
        setPreviewPageCount(Math.max(1, Math.round(pageCount)));
      }
    };
    window.addEventListener("message", onMessage);
    return () => {
      window.removeEventListener("message", onMessage);
    };
  }, [previewOrigin]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void requestPreview(doc, selectedTemplateId);
    }, 350);

    return () => {
      window.clearTimeout(timer);
    };
  }, [doc, requestPreview, selectedTemplateId]);

  const handleResetToAnalysis = useCallback(() => {
    suggestAbortRef.current?.abort();
    setIsSuggestingSection(null);
    setSuggestionError(null);
    setUndoAvailability({});
    setDoc(baseDoc);
    void Promise.all([
      saveBuilderDraft(sessionId, baseDoc, {
        templateId: selectedTemplateId,
        title: fileName,
        sectionCompletion: sectionCompletionRecord,
      }),
      clearBuilderSectionUndoForSession(sessionId),
    ]);
  }, [baseDoc, fileName, sectionCompletionRecord, selectedTemplateId, sessionId]);

  const handleToggleTemplatePanel = useCallback(() => {
    if (!templatePanelRef.current) return;
    if (isTemplatePanelCollapsed) {
      templatePanelRef.current.expand();
    } else {
      templatePanelRef.current.collapse();
    }
  }, [isTemplatePanelCollapsed]);

  const handleToggleSectionNav = useCallback(() => {
    setIsSectionNavCollapsed((prev) => !prev);
  }, []);

  // Hydrate sidebar collapse state from localStorage on mount. We use mount-time
  // hydration (rather than lazy initialiser) to keep server-rendered HTML stable.
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const sectionRaw = window.localStorage.getItem(
        "cv-builder.section-nav-collapsed",
      );
      if (sectionRaw === "true") setIsSectionNavCollapsed(true);
      const templateRaw = window.localStorage.getItem(
        "cv-builder.template-panel-collapsed",
      );
      if (templateRaw === "true") {
        setIsTemplatePanelCollapsed(true);
        // Defer so the imperative ref is bound before we collapse.
        queueMicrotask(() => {
          templatePanelRef.current?.collapse();
        });
      }
    } catch {
      // Ignore storage errors (private mode, quota, etc.).
    }
  }, []);

  // Persist section nav collapse state.
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        "cv-builder.section-nav-collapsed",
        isSectionNavCollapsed ? "true" : "false",
      );
    } catch {
      // Ignore storage errors.
    }
  }, [isSectionNavCollapsed]);

  // Persist template panel collapse state.
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(
        "cv-builder.template-panel-collapsed",
        isTemplatePanelCollapsed ? "true" : "false",
      );
    } catch {
      // Ignore storage errors.
    }
  }, [isTemplatePanelCollapsed]);

  return (
    <div className="min-h-[calc(100vh-180px)] rounded-xl border border-slate-200 bg-(--dashboard-surface) text-base">
      <ResizablePanelGroup direction={isMobile ? "vertical" : "horizontal"} className="min-h-[calc(100vh-180px)]">
        <ResizablePanel defaultSize={50} minSize={36}>
          <div className="flex min-h-[calc(100vh-180px)] flex-col border-r border-slate-200 bg-white">
            <header className="border-b border-slate-200 bg-white px-4 py-4 md:px-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-1 items-center gap-4">
                  <div>
                    <p className="text-xs uppercase tracking-[0.22em] text-slate-500">
                      Resume Builder
                    </p>
                    <h1 className="mt-1 text-2xl font-semibold text-slate-900">
                      {fileName}
                    </h1>
                  </div>
                  <div className="hidden min-w-[140px] flex-1 max-w-xs sm:block">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>Form completion</span>
                      <span className="font-semibold text-slate-900">{completionPercent}%</span>
                    </div>
                    <Progress value={completionPercent} className="mt-1 h-1.5 bg-slate-200" />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={handleToggleSectionNav}
                    title={isSectionNavCollapsed ? "Show sections" : "Hide sections"}
                    aria-label={isSectionNavCollapsed ? "Show sections" : "Hide sections"}
                    aria-pressed={isSectionNavCollapsed}
                  >
                    {isSectionNavCollapsed ? (
                      <PanelLeftOpen className="h-4 w-4" />
                    ) : (
                      <PanelLeftClose className="h-4 w-4" />
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={handleToggleTemplatePanel}
                    title={isTemplatePanelCollapsed ? "Show template" : "Hide template"}
                    aria-label={isTemplatePanelCollapsed ? "Show template" : "Hide template"}
                    aria-pressed={isTemplatePanelCollapsed}
                  >
                    {isTemplatePanelCollapsed ? (
                      <PanelRightOpen className="h-4 w-4" />
                    ) : (
                      <PanelRightClose className="h-4 w-4" />
                    )}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={handleResetToAnalysis}
                    title="Reset draft"
                    aria-label="Reset draft"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </Button>
                  <Button
                    type="button"
                    className="bg-emerald-600 hover:bg-emerald-700"
                    onClick={handleGenerate}
                    disabled={isGenerating}
                  >
                    <FileOutput className="mr-2 h-4 w-4" />
                    {isGenerating ? "Generating..." : "Download PDF"}
                  </Button>
                </div>
              </div>
            </header>

            <div
              className={cn(
                "grid min-h-0 flex-1 transition-[grid-template-columns] duration-200",
                isSectionNavCollapsed
                  ? "grid-cols-[56px_minmax(0,1fr)]"
                  : "grid-cols-[280px_minmax(0,1fr)]",
              )}
            >
              <div className="border-r border-slate-200 bg-white" data-tour="cv-sections">
                <CVBuilderSectionNav
                  sections={sectionMeta}
                  activeSection={activeSection}
                  onSectionChange={setActiveSection}
                  collapsed={isSectionNavCollapsed}
                  onToggleCollapsed={handleToggleSectionNav}
                />
              </div>
              <div className="min-w-0 p-4 md:p-6">
                <div className="sticky top-4 overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="border-b border-slate-200 px-5 py-4">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-2 text-sm text-slate-600">
                        <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                        Editing {activeSectionLabel}
                      </div>
                      <div className="flex items-center gap-4">
                        <Button
                          type="button"
                          className="bg-blue-700 text-white shadow-[0_8px_20px_rgba(51,93,211,0.2)] hover:bg-blue-600"
                          onClick={() => void handleSuggestSection()}
                          disabled={
                            !isDraftHydrated ||
                            !canSuggestActiveSection ||
                            isSuggestingSection !== null
                          }
                        >
                          {isSuggestingSection === activeSection ? (
                            <Loader2 className="mr-2 h-4 w-4 animate-spin text-white" />
                          ) : (
                            <Sparkles className="mr-2 h-4 w-4 text-white" />
                          )}
                          Suggest
                        </Button>
                        <Button
                          type="button"
                          size="icon"
                          variant="outline"
                          className="border-slate-300 text-slate-700 hover:bg-slate-100"
                          onClick={() => void handleRevertSection()}
                          disabled={
                            !isDraftHydrated ||
                            !undoAvailability[activeSection] ||
                            isSuggestingSection !== null
                          }
                          title={`Revert ${activeSectionLabel}`}
                        >
                          <Undo2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                    {suggestionError ? (
                      <p className="mt-3 text-sm text-rose-600">{suggestionError}</p>
                    ) : null}
                  </div>
                  <div className="max-h-[calc(100vh-290px)] overflow-y-auto px-5 py-5">
                    <p className="mb-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                      Fields marked with * are required for 100% section
                      readiness.
                    </p>
                    <CVBuilderForm
                      doc={doc}
                      activeSection={activeSection}
                      onDocChange={handleDocChange}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </ResizablePanel>

        <ResizableHandle withHandle />

        <ResizablePanel
          ref={templatePanelRef}
          defaultSize={50}
          minSize={40}
          collapsible
          collapsedSize={7}
          onCollapse={() => setIsTemplatePanelCollapsed(true)}
          onExpand={() => setIsTemplatePanelCollapsed(false)}
        >
          <div className="min-h-[calc(100vh-180px)] bg-(--dashboard-surface) p-4 md:p-5">
            {isTemplatePanelCollapsed ? (
              <div className="sticky top-4 flex min-h-[calc(100vh-220px)] flex-col items-center gap-3 rounded-xl border border-slate-200 bg-white py-3">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9"
                  onClick={handleToggleTemplatePanel}
                  title="Expand template panel"
                  aria-label="Expand template panel"
                >
                  <PanelRightOpen className="h-4 w-4" />
                </Button>
                <p
                  className="select-none text-xs font-semibold uppercase tracking-[0.22em] text-slate-500"
                  style={{ writingMode: "vertical-rl", transform: "rotate(180deg)" }}
                >
                  Template
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <CVBuilderTemplatePanel
                  templates={TEMPLATE_OPTIONS}
                  selectedTemplateId={selectedTemplateId}
                  onTemplateChange={setSelectedTemplateId}
                  onOpenPreview={() =>
                    window.open(
                      `/cv/templates?id=${selectedTemplateId}`,
                      "_blank",
                      "noopener,noreferrer",
                    )
                  }
                  onDownload={handleGenerate}
                  canDownload={false}
                  isGenerating={isGenerating}
                  generationError={generationError}
                  showDownload={false}
                  showDetails={false}
                />

                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                  <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
                    <div>
                      <p className="text-xs uppercase tracking-[0.2em] text-slate-500">
                        Live CV render
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-sm">
                        <p className="font-medium text-slate-900">
                          Uses current form data with template {selectedTemplateId}
                        </p>
                        {previewUrl ? (
                          <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                            Approx. {previewPageCount} page
                            {previewPageCount === 1 ? "" : "s"}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="border-slate-300"
                      onClick={() => void requestPreview(doc, selectedTemplateId)}
                      disabled={isPreviewLoading}
                    >
                      <RefreshCw
                        className={`mr-2 h-4 w-4 ${isPreviewLoading ? "animate-spin" : ""}`}
                      />
                      Refresh
                    </Button>
                  </div>
                  <div className="bg-slate-100 p-2">
                    {previewUrl ? (
                      <iframe
                        key={previewUrl}
                        src={previewUrl}
                        title="Live CV template preview"
                        className="w-full rounded-lg border border-slate-200 bg-white"
                        style={{ height: `${previewFrameHeight}px` }}
                      />
                    ) : (
                      <div className="flex min-h-[680px] items-center justify-center rounded-lg border border-slate-200 bg-white text-sm text-slate-600">
                        {isPreviewLoading ? "Rendering template..." : "No preview available."}
                      </div>
                    )}
                    {previewError ? (
                      <p className="mt-2 text-sm text-rose-600">{previewError}</p>
                    ) : null}
                  </div>
                </div>
              </div>
            )}
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  );
}
