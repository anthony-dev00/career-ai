"use client";

import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  CheckCircle,
  Clock,
  ExternalLink,
  Eye,
  GraduationCap,
  ChevronRight,
  FileSearch,
  Pencil,
  Sparkles,
  Star,
  Volume2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CircularProgress } from "@/components/ui/CircularProgress";
import {
  Button as InstButton,
  Flex,
  Heading,
  IconButton,
  Link as InstLink,
  List,
  Modal,
  Text,
  View,
} from "@instructure/ui";
import { extractLessonSections } from "@/lib/curriculum/lesson-toc";
import { useStudentLessonTabs } from "./useStudentLessonTabs";
import { useAccessibility } from "@/hooks/useAccessibility";
import dynamic from "next/dynamic";
import { Skeleton } from "@/components/ui/skeleton";
import { CurriculumLessonViewerProvider } from "@/components/curriculum/editor/curriculum-lesson-viewer-context";
import { JournalScrollAnchorProvider } from "@/components/curriculum/editor/journal-scroll-anchor";
import { LessonWorkspaceProvider } from "@/components/providers/lesson-workspace-provider";
import { lessonContentHasJournalWidget, extractLessonActivities } from "@/lib/curriculum/lesson-content-utils";
import { type CarryForwardLesson } from "@/components/curriculum/widgets/LessonJournal";
import { buildSpeechLessonLaunchPayload } from "@/lib/curriculum/tool-launch";
import type {
  CurriculumLessonDetail,
  CurriculumToolType,
  LessonToolSessionStatus,
  ToolActivityConfig,
} from "@/lib/curriculum/types";
import { SCRIPT_URL_LIMIT, TOOL_DISPLAY_NAMES, TOOL_ROUTE_MAP } from "@/lib/curriculum/constants";

const CurriculumViewer = dynamic(
  () => import("@/components/curriculum/editor/CurriculumViewer"),
  { loading: () => <Skeleton className="h-48 w-full rounded-xl" /> },
);

const LessonJournal = dynamic(
  () =>
    import("@/components/curriculum/widgets/LessonJournal").then((m) => ({
      default: m.LessonJournal,
    })),
  { loading: () => <Skeleton className="h-40 w-full rounded-xl" /> },
);

const ToolCompletionCard = dynamic(
  () =>
    import("@/components/curriculum/widgets/ToolCompletionCard").then((m) => ({
      default: m.ToolCompletionCard,
    })),
  { loading: () => <Skeleton className="h-20 w-full rounded-xl" /> },
);

const CurriculumToolLauncher = dynamic(
  () =>
    import("@/components/curriculum/widgets/CurriculumToolLauncher").then(
      (m) => ({ default: m.CurriculumToolLauncher }),
    ),
  { loading: () => <Skeleton className="h-10 w-32 rounded" /> },
);

interface LessonViewClientProps {
  lesson: CurriculumLessonDetail;
  classId: string;
  /** Display name of the class — shown as the first breadcrumb segment. */
  className?: string;
  unitTitle: string;
  /** URL of the parent week page — used for breadcrumb and "Back to Week" */
  returnTo: string;
  /** URL of the next lesson (or week page if on the last lesson) */
  nextUrl: string;
  isTeacher?: boolean;
  /** Staff preview: render lesson as a student would see it (readonly, no saves) */
  viewAsStudent?: boolean;
  carryForwardLessons?: CarryForwardLesson[];
  /** Lesson point value (optional, shown in metadata row) */
  points?: number | null;
  /**
   * Server reading level (e.g. `"EASY"` when curriculum uses IDD mode).
   * Easy Read chrome and the “Aa Easy Read” chip follow client `isEasyRead` (layout toggle + this).
   */
  readingLevel?: string | null;
  /**
   * Server default: true when class curriculum template has `iddMode` or staff uses `?easyRead=1`.
   * Students may override with the on-page toggle; preference is stored in `localStorage`.
   */
  easyReadLessonUi?: boolean;
}

/** Persists student Easy Read vs standard layout (lesson page only). */
const LESSON_EASY_READ_UI_STORAGE_KEY = "thorne-lesson-easy-read-ui";

function readLessonEasyReadPreference(easyReadFromServer: boolean): boolean {
  try {
    if (typeof window === "undefined") return easyReadFromServer;
    const stored = window.localStorage.getItem(LESSON_EASY_READ_UI_STORAGE_KEY);
    if (stored === "1") return true;
    if (stored === "0") return false;
  } catch {
    /* private mode / quota */
  }
  return easyReadFromServer;
}

function persistLessonEasyReadPreference(next: boolean): void {
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(LESSON_EASY_READ_UI_STORAGE_KEY, next ? "1" : "0");
    }
  } catch {
    /* ignore */
  }
}

function buildToolUrl(
  config: ToolActivityConfig,
  classId: string,
  lessonId: string,
  returnTo: string,
): string {
  const base = TOOL_ROUTE_MAP[config.toolType] ?? "";
  if (!base) return "";

  if (config.toolType === "SPEECH_COACH") {
    const { params } = buildSpeechLessonLaunchPayload(config, {
      classId,
      lessonId,
      returnTo,
    });
    return `${base}?${params.toString()}`;
  }

  const isCvAnalysis = config.toolType === "CV_ANALYSIS";
  const isWorkSimulation = config.toolType === "WORK_SIMULATION";
  const params = new URLSearchParams({
    curriculumClassId: classId,
    curriculumLessonId: lessonId,
    returnTo,
    ...(config.careerCluster ? { cluster: config.careerCluster } : {}),
    ...(config.jobRole
      ? {
          job: config.jobRole,
          ...(isCvAnalysis ? { role: config.jobRole } : {}),
        }
      : {}),
    ...(config.additionalParams ?? {}),
    ...(config.jobRole ? { job: config.jobRole } : {}),
    ...(isWorkSimulation ? { fromLesson: "true" } : {}),
    ...config.additionalParams,
  });

  if (isCvAnalysis) {
    const mode = config.additionalParams?.["mode"] === "blank" ? "blank" : "upload";
    const rubricFocus =
      config.additionalParams?.["rubricFocus"] ??
      config.additionalParams?.["rubric_focus"] ??
      undefined;

    const bytes = new TextEncoder().encode(
      JSON.stringify({
        mode,
        rubricFocus,
        cluster: config.careerCluster,
        role: config.jobRole,
      }),
    );
    const binary = Array.from(bytes, (byte) => String.fromCodePoint(byte)).join("");
    params.set("context", btoa(binary));
  }

  return `${base}?${params.toString()}`;
}

function prepareSpeechCoachScript(config: ToolActivityConfig): void {
  if (config.toolType !== "SPEECH_COACH") return;
  const script = config.script ?? config.additionalParams?.["script"];
  if (typeof window !== "undefined" && window.sessionStorage) {
    window.sessionStorage.removeItem("curriculum-speech-script");
    if (script && script.length > SCRIPT_URL_LIMIT) {
      window.sessionStorage.setItem("curriculum-speech-script", script);
    }
  }
}

// ─── Shared hook for tool-session state ──────────────────────────────────────

function useToolSession(
  classId: string,
  lessonId: string,
  toolActivityConfig: ToolActivityConfig | null | undefined,
) {
  const [toolSession, setToolSession] = useState<LessonToolSessionStatus | null>(null);

  useEffect(() => {
    if (!toolActivityConfig || toolActivityConfig.toolType === "NONE") {
      setToolSession(null);
      return;
    }
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch(
          `/api/curriculum/classes/${classId}/lessons/${lessonId}/tool-session`,
        );
        if (!res.ok) { if (!cancelled) setToolSession(null); return; }
        const { data } = (await res.json()) as { data: LessonToolSessionStatus };
        if (!cancelled) setToolSession(data);
      } catch { if (!cancelled) setToolSession(null); }
    }
    load();
    return () => { cancelled = true; };
  }, [classId, lessonId, toolActivityConfig]);

  return toolSession;
}

// ─── Shared hook for Speech Coach sessionStorage ──────────────────────────────

function useSpeechCoachScript(
  classId: string,
  lessonId: string,
  toolActivityConfig: ToolActivityConfig | null | undefined,
  lessonUrl: string,
) {
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (toolActivityConfig?.toolType !== "SPEECH_COACH") {
      window.sessionStorage.removeItem("curriculum-speech-script");
      return;
    }
    const { storedScript } = buildSpeechLessonLaunchPayload(toolActivityConfig, {
      classId,
      lessonId,
      returnTo: lessonUrl,
    });
    window.sessionStorage.removeItem("curriculum-speech-script");
    if (storedScript) window.sessionStorage.setItem("curriculum-speech-script", storedScript);
  }, [classId, lessonId, toolActivityConfig, lessonUrl]);
}

function extractPlateText(node: unknown): string {
  if (typeof node !== "object" || node === null) return "";
  const n = node as { text?: string; children?: unknown[] };
  if (typeof n.text === "string") return n.text;
  if (Array.isArray(n.children)) return n.children.map(extractPlateText).join(" ");
  return "";
}

// ─── Student lesson view ──────────────────────────────────────────────────────

interface StudentLessonViewProps {
  lesson: CurriculumLessonDetail;
  classId: string;
  className?: string;
  unitTitle: string;
  returnTo: string;
  nextUrl: string;
  carryForwardLessons: CarryForwardLesson[];
  viewAsStudent?: boolean;
  points?: number | null;
  /** Same semantics as `LessonViewClient` — server IDD signal; chip also tracks client Easy Read toggle. */
  readingLevel?: string | null;
  easyReadLessonUi?: boolean;
}

function StudentLessonView({
  lesson,
  classId,
  className = "",
  unitTitle,
  returnTo,
  nextUrl,
  carryForwardLessons,
  viewAsStudent = false,
  points,
  readingLevel: _readingLevel,
  easyReadLessonUi: easyReadFromServer = false,
}: StudentLessonViewProps) {
  const [easyReadUiOn, setEasyReadUiOn] = useState(easyReadFromServer);

  useEffect(() => {
    setEasyReadUiOn(readLessonEasyReadPreference(easyReadFromServer));
  }, [easyReadFromServer, lesson.id]);

  // Easy Read flips the global accessibility "dyslexia-friendly" switch too.
  // The accessibility widget owns font/letter-spacing/line-height tweaks; by
  // delegating to it we get the same dyslexia-friendly typography the
  // accessibility menu already provides, instead of maintaining a parallel
  // path inside the lesson view.
  const updateAccessibility = useAccessibility((s) => s.updateSetting);
  const setEasyReadPreference = useCallback(
    (next: boolean) => {
      setEasyReadUiOn(next);
      persistLessonEasyReadPreference(next);
      updateAccessibility("dyslexiaFriendly", next);
    },
    [updateAccessibility],
  );

  const isEasyRead = easyReadUiOn;
  /** Canvas-like standard student lesson (ref image 1) */
  const canvasPrimary = "#0056D2";
  const stdRailCard: CSSProperties = {
    borderRadius: 8,
    border: "1px solid #E5E7EB",
    background: "#fff",
    boxShadow: "0 1px 2px rgba(0,0,0,0.06)",
  };
  const router = useRouter();
  const [isCompleted, setIsCompleted] = useState(lesson.isCompleted);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [completionError, setCompletionError] = useState<string | null>(null);
  const [bookmarked, setBookmarked] = useState(false);
  /** Kept for the Easy Read CSS branches that still read this flag, but the
      user-facing toggle is gone — the accessibility widget owns text-size /
      line-height now. Always `false`. */
  const simpleView = false;
  const [activeSection, setActiveSection] = useState(0);
  // `activeTab` / `setActiveTab` come from `useStudentLessonTabs` below
  // (declared after lessonActivities is computed). The hook also owns
  // URL hydration + write-back, so this component doesn't need the
  // local useState + mount effect anymore.
  /**
   * Reading-progress (0–1) tracking the main column's own scroll position.
   * The page no longer scrolls because the lesson view fills the viewport;
   * the scrollable element is the main `<Flex.Item>` below. We attach the
   * listener via a callback ref so it survives re-mounts.
   */
  const [scrollProgress, setScrollProgress] = useState(0);
  const [mainScrollNode, setMainScrollNode] = useState<HTMLElement | null>(null);
  // Callback ref is intentionally minimal — it only stores the node in
  // state. The scroll listener lives in the effect below so it gets a
  // matching cleanup: previously the listener was added directly inside
  // the callback ref and never removed, accumulating one extra listener
  // per HMR / remount on the same DOM element.
  const mainScrollRef = useCallback((node: HTMLElement | null) => {
    setMainScrollNode(node);
  }, []);
  useEffect(() => {
    if (!mainScrollNode) return;
    const node = mainScrollNode;
    const update = () => {
      const max = node.scrollHeight - node.clientHeight;
      setScrollProgress(max > 0 ? Math.min(1, node.scrollTop / max) : 0);
    };
    update();
    node.addEventListener("scroll", update, { passive: true });
    return () => {
      node.removeEventListener("scroll", update);
    };
  }, [mainScrollNode]);

  const plateInstructionContent = useMemo(
    () => (Array.isArray(lesson.instructionContent) ? lesson.instructionContent : []),
    [lesson.instructionContent],
  );

  const hasEmbeddedJournalWidget = useMemo(
    () => lessonContentHasJournalWidget(plateInstructionContent),
    [plateInstructionContent],
  );

  const lessonSections = useMemo(
    () => extractLessonSections(plateInstructionContent),
    [plateInstructionContent],
  );

  const lessonActivities = useMemo(
    () => extractLessonActivities(plateInstructionContent),
    [plateInstructionContent],
  );


  /** Filter Plate root to only the activity-step node matching stepNumber. */
  const pickActivityNode = useCallback(
    (nodes: unknown[], stepNumber: number): unknown[] => {
      const out: unknown[] = [];
      const walk = (arr: unknown[]): boolean => {
        for (const n of arr) {
          if (!n || typeof n !== "object") continue;
          const obj = n as Record<string, unknown>;
          if (obj.type === "activity-step" && obj.stepNumber === stepNumber) {
            out.push(obj);
            return true;
          }
          if (Array.isArray(obj.children) && walk(obj.children as unknown[])) return true;
        }
        return false;
      };
      walk(nodes);
      return out;
    },
    [],
  );

  // `handleNavigateToActivity` was used by the old standalone Activities panel
  // (replaced by per-activity tabs). Removed to clear the unused-var lint;
  // tab switching now goes through `setActiveTab` directly via the URL hook +
  // launch buttons.

  const [lessonUrl, setLessonUrl] = useState(returnTo);
  useEffect(() => {
    setLessonUrl(window.location.pathname + window.location.search);
  }, []);

  const toolSession = useToolSession(classId, lesson.id, lesson.toolActivityConfig);
  useSpeechCoachScript(classId, lesson.id, lesson.toolActivityConfig, lessonUrl);

  const toolUrl =
    lesson.toolActivityConfig && lesson.toolActivityConfig.toolType !== "NONE"
      ? buildToolUrl(lesson.toolActivityConfig, classId, lesson.id, lessonUrl)
      : null;
  const toolLabel =
    lesson.toolActivityConfig
      ? (TOOL_DISPLAY_NAMES[lesson.toolActivityConfig.toolType] ?? "Launch Tool")
      : "Launch Tool";

  const perSectionMinutes = Math.max(5, Math.floor(lesson.durationMinutes / Math.max(1, lessonSections.length)));

  // ── Per-activity tabs ───────────────────────────────────────────────────────
  // All tab state (list, active key, URL round-trip) lives in the
  // `useStudentLessonTabs` hook so this component doesn't carry 80
  // lines of unrelated tab plumbing. See the hook for hydration order,
  // stale-bookmark guards, and the first-render URL-write skip.
  const hasTool =
    lesson.toolActivityConfig != null && lesson.toolActivityConfig.toolType !== "NONE";
  const { tabs, activeTab, setActiveTab, activeTabObj } = useStudentLessonTabs({
    lessonActivities,
    hasTool,
    toolLabel,
    hasEmbeddedJournalWidget,
    reflectionPrompt: lesson.reflectionPrompt,
  });

  // ── Scroll-spy: highlight the currently-on-screen section in the TOC ──────
  // Direct scrollTop comparison. IntersectionObserver was too brittle (when no
  // heading sits in the narrow active band, nothing fires and the pointer goes
  // stale). Instead, on every scroll we pick the LAST heading whose top edge
  // has crossed the trigger line (~80 px from the top of the container). That
  // mirrors how a student naturally reads: the heading just-above-the-fold is
  // what they're inside of.
  //
  // Depends on `activeTab` because switching tabs swaps the rendered
  // Plate content (new headings appear), so the cached run() needs to
  // re-execute against the new DOM. Declared after `useStudentLessonTabs`
  // returns so the dep reference is in scope.
  useEffect(() => {
    if (!mainScrollNode) return;
    let frame: number | null = null;
    const TRIGGER_PX = 80;

    const run = () => {
      frame = null;
      const headings = Array.from(
        mainScrollNode.querySelectorAll<HTMLElement>("h2, h3"),
      );
      if (headings.length === 0) {
        setActiveSection(0);
        return;
      }
      const rootTop = mainScrollNode.getBoundingClientRect().top;
      let activeIdx = 0;
      for (let i = 0; i < headings.length; i++) {
        const topFromRoot = headings[i].getBoundingClientRect().top - rootTop;
        if (topFromRoot <= TRIGGER_PX) activeIdx = i;
        else break;
      }
      setActiveSection(activeIdx);
    };
    const schedule = () => {
      if (frame != null) return;
      frame = requestAnimationFrame(run);
    };
    run();
    mainScrollNode.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      if (frame != null) cancelAnimationFrame(frame);
      mainScrollNode.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, [mainScrollNode, activeTab]);

  /** Plate content scoped to the active tab. Falls back to full content on the Lesson tab. */
  const viewerContent = useMemo(() => {
    if (activeTabObj?.kind === "activity" && activeTabObj.stepNumber != null) {
      return pickActivityNode(plateInstructionContent, activeTabObj.stepNumber);
    }
    return plateInstructionContent;
  }, [activeTabObj, pickActivityNode, plateInstructionContent]);

  const curriculumViewerContext = useMemo(
    () => ({
      classId,
      lessonId: lesson.id,
      isTeacher: false,
      isStudentPreview: viewAsStudent,
      lessonJournalActivityPrompt: lesson.reflectionPrompt,
      lessonJournalCarryForwardLessons: carryForwardLessons,
      lessonJournalReadOnly: isCompleted,
      resolveToolLaunchUrl: (toolType: string) => {
        const base = lesson.toolActivityConfig;
        const cfg: ToolActivityConfig =
          base && base.toolType === toolType
            ? base
            : { toolType: toolType as CurriculumToolType, additionalParams: {} };
        if (!cfg || cfg.toolType === "NONE" || cfg.toolType === "ALL") return "";
        return buildToolUrl(cfg, classId, lesson.id, lessonUrl);
      },
      toolActivityConfig: lesson.toolActivityConfig ?? null,
      toolSession,
      perSectionMinutes,
      activityStepDisplayOrder: lessonActivities.reduce<Record<string, number>>(
        (acc, a, idx) => {
          acc[a.stepKey] = idx + 1;
          return acc;
        },
        {},
      ),
      // Lesson tab uses launch cards (no inline widgets); activity tab renders the full widget.
      renderActivitiesInline: activeTabObj?.kind === "activity",
      onLaunchActivity: (stepKey: string) => setActiveTab(stepKey),
    }),
    [lesson, classId, lessonUrl, carryForwardLessons, isCompleted, viewAsStudent, toolSession, perSectionMinutes, lessonActivities, activeTabObj?.kind, setActiveTab],
  );

  const completedToolSession =
    toolSession?.status === "COMPLETED" && toolSession.sessionId ? toolSession : null;

  const interviewLaunchContext =
    lesson.toolActivityConfig?.toolType === "AI_INTERVIEW"
      ? {
          targetRole: lesson.toolActivityConfig.jobRole?.trim() || "General Interview",
          industry: lesson.toolActivityConfig.careerCluster?.trim() || "General",
          questionFocus:
            lesson.toolActivityConfig.additionalParams?.questionFocus?.trim() ||
            lesson.objective?.trim() ||
            lesson.title,
        }
      : undefined;

  // Confirmation gate — Mark as Complete is irreversible (the lesson page
  // flips to read-only and the journal stops auto-saving). The button used
  // to fire the POST directly; now it opens a Modal first.
  const [confirmCompleteOpen, setConfirmCompleteOpen] = useState(false);

  async function performComplete() {
    setIsSubmitting(true);
    setCompletionError(null);
    try {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/lessons/${lesson.id}/complete`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({}) },
      );
      if (!res.ok) throw new Error("Failed to complete lesson");
      setIsCompleted(true);
      setActiveSection(lessonSections.length);
      setConfirmCompleteOpen(false);
    } catch {
      setCompletionError("Unable to save progress. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleComplete() {
    if (isCompleted || isSubmitting) return;
    setConfirmCompleteOpen(true);
  }

  function handleListenAll() {
    if (typeof window === "undefined" || !window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const text = [lesson.title, ...plateInstructionContent.map(extractPlateText)]
      .join(". ")
      .replace(/\s+/g, " ")
      .trim();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  }

  // Break-modal handlers removed (sidebar card removed).

  // Key by lesson.id only. The earlier `${lesson.id}-${activeTab}` key
  // re-instantiated the whole Plate editor (Slate normalize over every
  // node) on every tab click — a 50-min lesson with thousands of nodes
  // re-paid that cost on each switch. The viewer accepts a new
  // `content` prop on tab change instead, which lets Slate diff and
  // remount only the subtree that actually changed.
  const curriculumViewer = (
    <CurriculumViewer
      key={lesson.id}
      content={viewerContent}
      variant="student"
    />
  );

  // Workspace provider is hoisted to wrap the whole lesson body below so the
  // standalone LessonJournal (rendered outside the viewer card on the Lesson
  // + Reflection tabs) shares one workspace fetch with the embedded widgets
  // inside the Plate viewer.
  const wrappedViewer = viewAsStudent ? (
    curriculumViewer
  ) : (
    <JournalScrollAnchorProvider lessonId={lesson.id}>
      {curriculumViewer}
    </JournalScrollAnchorProvider>
  );

  const sectionCount = Math.max(lessonSections.length, 1);
  const completedSectionCount = isCompleted ? sectionCount : Math.min(activeSection, sectionCount);

  const lessonBodyFontSize = isEasyRead && simpleView ? "1.125rem" : isEasyRead ? "0.9375rem" : undefined;
  const lessonBodyLineHeight = isEasyRead && simpleView ? 1.7 : isEasyRead ? 1.55 : undefined;

  const lessonBody = (
    // Plain <div> on purpose: InstUI's <View> emits its own emotion classes
    // that clobbered `display: flex` here on the outer shell. Lesson view
    // fills exactly the viewport so the top chrome stays pinned, the body
    // has its own scroll container, and the right rail never scrolls with
    // the page.
    <div
      style={{
        height: "100vh",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        background: isEasyRead ? "#F5F5F5" : "#F8FAFC",
      }}
    >
      {/* Mark-as-Complete confirmation. Irreversible action → require an
          explicit second click before posting to /complete. */}
      <Modal
        open={confirmCompleteOpen}
        onDismiss={() => !isSubmitting && setConfirmCompleteOpen(false)}
        label="Submit lesson for completion"
        size="small"
        shouldCloseOnDocumentClick={!isSubmitting}
      >
        <Modal.Header>
          <Heading level="h3" margin="0">
            Submit this lesson?
          </Heading>
        </Modal.Header>
        <Modal.Body>
          <View as="div" padding="small">
            <Text as="p" lineHeight="default" style={{ margin: "0 0 12px 0" }}>
              Marking <strong>{lesson.title}</strong> as complete will submit your
              work for this lesson. After this, you won&apos;t be able to edit
              your journal entries or activity responses on this lesson.
            </Text>
            <Text as="p" size="small" color="secondary" style={{ margin: 0 }}>
              You can still review the lesson and your saved entries at any time.
            </Text>
            {completionError && (
              <View as="div" margin="small 0 0 0">
                <Text color="danger" size="small">{completionError}</Text>
              </View>
            )}
          </View>
        </Modal.Body>
        <Modal.Footer>
          <InstButton
            margin="0 x-small 0 0"
            onClick={() => setConfirmCompleteOpen(false)}
            interaction={isSubmitting ? "disabled" : "enabled"}
          >
            Keep editing
          </InstButton>
          <InstButton
            color="success"
            onClick={performComplete}
            interaction={isSubmitting ? "disabled" : "enabled"}
          >
            {isSubmitting ? "Submitting…" : "Submit & complete"}
          </InstButton>
        </Modal.Footer>
      </Modal>

      {/* Student preview banner */}
      {viewAsStudent && (
        <View as="div" background="alert" padding="x-small medium">
          <Flex alignItems="center" justifyItems="space-between">
            <Flex.Item>
              <Text size="small" color="primary">
                <Eye aria-hidden style={{ display: "inline", width: 14, height: 14, marginRight: 6, verticalAlign: "middle" }} />
                <strong>Student Preview</strong> — readonly view of the student experience
              </Text>
            </Flex.Item>
            <Flex.Item>
              <Link href={`/curriculum/classes/${classId}/lessons/${lesson.id}`}>
                <InstButton size="small" withBackground={false}>Exit Preview</InstButton>
              </Link>
            </Flex.Item>
          </Flex>
        </View>
      )}

      {/*
        Top chrome — collapsed to a single row:
        Breadcrumb on the left, lesson actions (Prev / Mark Complete / Next)
        on the right. Easy Read Simple-View toggle + Listen are merged here too
        so we don't stack a second utility row. ~80 px total instead of ~150.
      */}
      <View
        as="div"
        background="primary"
        borderWidth="0 0 small 0"
        borderColor="primary"
        padding="x-small medium"
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          {/* Breadcrumb */}
          <nav aria-label="Breadcrumb" style={{ flex: "1 1 auto", minWidth: 0 }}>
            <ol
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 6,
                listStyle: "none",
                margin: 0,
                padding: 0,
                fontSize: 13,
                color: "#0070D2",
              }}
            >
              {className && (
                <li style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <Link href={`/curriculum/classes/${classId}`} style={{ color: "inherit", textDecoration: "none" }}>
                    {className}
                  </Link>
                  <ChevronRight aria-hidden size={14} style={{ flexShrink: 0, opacity: 0.6, color: "#9CA3AF" }} />
                </li>
              )}
              <li style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Link href={`/curriculum/classes/${classId}`} style={{ color: "inherit", textDecoration: "none" }}>
                  Modules
                </Link>
                <ChevronRight aria-hidden size={14} style={{ flexShrink: 0, opacity: 0.6, color: "#9CA3AF" }} />
              </li>
              <li style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <Link href={returnTo} style={{ color: "inherit", textDecoration: "none" }}>
                  {unitTitle}
                </Link>
                <ChevronRight aria-hidden size={14} style={{ flexShrink: 0, opacity: 0.6, color: "#9CA3AF" }} />
              </li>
              <li>
                <span style={{ color: "#2D3B45", fontWeight: 600 }} aria-current="page">
                  {lesson.title}
                </span>
              </li>
            </ol>
          </nav>

          {/* Right cluster: Easy Read utilities (if active) + lesson actions.
              Simple View toggle removed — it rendered as a broken-looking X
              switch without a visible label, and the accessibility widget
              already owns text-size / line-height controls. */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
            {isEasyRead && (
              <InstButton
                size="small"
                color="primary"
                aria-label="Listen to full lesson"
                onClick={handleListenAll}
                renderIcon={<Volume2 aria-hidden size={14} />}
              >
                Listen
              </InstButton>
            )}
            <InstButton
              withBackground={false}
              size="small"
              color="secondary"
              aria-label={isEasyRead ? "Go back" : "Go to previous page"}
              onClick={() => router.back()}
            >
              ← {isEasyRead ? "Back" : "Previous"}
            </InstButton>
            {completionError && (
              <Text color="danger" size="small">
                {completionError}
              </Text>
            )}
            {isCompleted ? (
              <Flex alignItems="center" gap="x-small">
                <CheckCircle aria-hidden style={{ width: 15, height: 15, color: "#00AC18" }} />
                <Text size="small" weight="bold" style={{ color: "#00AC18" }}>
                  Completed
                </Text>
              </Flex>
            ) : (
              <InstButton
                color="success"
                size="small"
                onClick={handleComplete}
                interaction={isSubmitting ? "disabled" : "enabled"}
                renderIcon={<CheckCircle aria-hidden style={{ width: 14, height: 14 }} />}
              >
                {isSubmitting ? "Saving…" : "Mark as Complete"}
              </InstButton>
            )}
            {!isEasyRead && (
              <InstButton
                color="primary"
                size="small"
                aria-label="Go to next lesson"
                onClick={() => router.push(nextUrl)}
              >
                Next →
              </InstButton>
            )}
          </div>
        </div>
      </View>

      {/* The previous standalone Previous/Mark/Next row was folded into the
          breadcrumb row above; this comment marks the deletion point. */}

      {/* Lesson title + metadata — compressed to a single row (title + meta pills
          + Easy Read + bookmark). Padding tightened from "medium large" to
          "small large" so the body gets ~24 px more breathing room above the
          tab bar without losing the visual hierarchy. */}
      <View as="div" background="primary" borderWidth="0 0 small 0" borderColor="primary" padding="small large">
        <Flex alignItems="center" gap="small" margin="0">
          <Flex.Item shouldGrow shouldShrink>
            <Heading
              level="h2"
              as="h1"
              margin="0"
              themeOverride={{ h2FontSize: "1.5rem", h2FontWeight: 700 }}
            >
              {lesson.title}
            </Heading>
          </Flex.Item>
          <Flex.Item>
            <InstButton
              size="small"
              color={isEasyRead ? "primary-inverse" : "secondary"}
              withBackground={!isEasyRead ? false : true}
              aria-label={isEasyRead ? "Standard lesson layout" : "Easy Read lesson layout"}
              title={isEasyRead ? "Switch to standard layout" : "Switch to Easy Read layout"}
              onClick={() => setEasyReadPreference(!easyReadUiOn)}
              renderIcon={isEasyRead ? <BookOpen aria-hidden size={16} /> : <Sparkles aria-hidden size={16} />}
            >
              {isEasyRead ? "Standard" : "Easy Read"}
            </InstButton>
          </Flex.Item>
          <Flex.Item>
            <IconButton
              size="small"
              withBackground={false}
              withBorder={false}
              screenReaderLabel={bookmarked ? "Remove bookmark" : "Bookmark lesson"}
              onClick={() => setBookmarked((b) => !b)}
            >
              <Star aria-hidden size={18} fill={bookmarked ? "#F59E0B" : "none"} color={bookmarked ? "#F59E0B" : "#9CA3AF"} />
            </IconButton>
          </Flex.Item>
        </Flex>

        <Flex gap="small" alignItems="center" wrap="wrap">
          <Flex.Item>
            <Text size="small" color="secondary">
              <BookOpen aria-hidden style={{ display: "inline", width: 13, height: 13, marginRight: 4, verticalAlign: "middle" }} />
              Lesson
            </Text>
          </Flex.Item>
          <Flex.Item><Text size="small" color="secondary" aria-hidden>|</Text></Flex.Item>
          <Flex.Item>
            <Text size="small" color="secondary">
              <Clock aria-hidden style={{ display: "inline", width: 13, height: 13, marginRight: 4, verticalAlign: "middle" }} />
              {lesson.durationMinutes} min
            </Text>
          </Flex.Item>
          {points != null && points > 0 && (
            <>
              <Flex.Item><Text size="small" color="secondary" aria-hidden>|</Text></Flex.Item>
              <Flex.Item>
                <Text size="small" color="secondary">
                  <Star aria-hidden style={{ display: "inline", width: 13, height: 13, marginRight: 4, verticalAlign: "middle" }} />
                  {points} points
                </Text>
              </Flex.Item>
            </>
          )}
          {/* "Visible" pill removed — that's an author-side publish state, not student-facing. */}
          {isEasyRead && (
            <>
              <Flex.Item><Text size="small" color="secondary" aria-hidden>|</Text></Flex.Item>
              <Flex.Item>
                <span style={{ fontSize: 12, color: "#374151", background: "#F3F4F6", borderRadius: 4, padding: "2px 6px", fontWeight: 500 }}>
                  Aa Easy Read
                </span>
              </Flex.Item>
            </>
          )}
        </Flex>
      </View>

      {/* In-page trail below the lesson timer — only on focused tabs (activity / tool / journal). */}
      {activeTabObj && activeTabObj.kind !== "lesson" && (
        <View as="div" background="primary" borderWidth="0 0 small 0" borderColor="primary" padding="x-small large">
          <nav aria-label="Lesson section trail">
            <ol
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                gap: 6,
                listStyle: "none",
                margin: 0,
                padding: 0,
                fontSize: 12,
                color: "#6B7280",
              }}
            >
              <li style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                <InstLink as="button" onClick={() => setActiveTab("lesson")} isWithinText={false}>
                  {lesson.title}
                </InstLink>
                <ChevronRight aria-hidden size={12} style={{ flexShrink: 0, opacity: 0.7 }} />
              </li>
              <li>
                <span style={{ color: "#111827", fontWeight: 500 }} aria-current="page">
                  {activeTabObj.fullLabel ?? activeTabObj.label}
                </span>
              </li>
            </ol>
          </nav>
        </View>
      )}

      {/* Tab bar — Lesson + one tab per activity (+ tool / reflection tabs when applicable) */}
      <View as="div" background="primary" borderWidth="0 0 small 0" borderColor="primary">
        <div
          role="tablist"
          aria-label="Lesson sections"
          style={{
            display: "flex",
            gap: 0,
            padding: "0 24px",
            background: "#fff",
            borderBottom: "1px solid #E5E7EB",
            overflowX: "auto",
            scrollbarWidth: "thin",
            ...(isEasyRead ? { background: "#F9FAFB" } : {}),
          }}
        >
          {tabs.map((t) => {
            const isActive = t.key === activeTab;
            const activeColor = isEasyRead ? "#0770A3" : canvasPrimary;
            return (
              <div
                key={t.key}
                role="tab"
                aria-selected={isActive}
                tabIndex={isActive ? 0 : -1}
                title={t.fullLabel ?? t.label}
                data-tab-key={t.key}
                onClick={() => setActiveTab(t.key)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    setActiveTab(t.key);
                  } else if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
                    const allTabs = e.currentTarget.parentElement?.querySelectorAll<HTMLElement>('[role="tab"]');
                    if (!allTabs) return;
                    const idx = Array.from(allTabs).indexOf(e.currentTarget);
                    const next = e.key === "ArrowRight"
                      ? (idx + 1) % allTabs.length
                      : (idx - 1 + allTabs.length) % allTabs.length;
                    allTabs[next]?.focus();
                    allTabs[next]?.click();
                  }
                }}
                style={{
                  padding: "10px 16px",
                  fontSize: 14,
                  fontWeight: isActive ? 600 : 400,
                  color: isActive ? activeColor : "#6B7280",
                  borderBottom: isActive ? `2px solid ${activeColor}` : "2px solid transparent",
                  cursor: isActive ? "default" : "pointer",
                  userSelect: "none",
                  whiteSpace: "nowrap",
                  flexShrink: 0,
                }}
              >
                {t.label}
              </div>
            );
          })}
        </div>
      </View>

      {/* Body fills the remaining viewport height. The two-column row inside
          is a flex row; only the main column scrolls, the right rail stays
          pinned. The top chrome (banners, breadcrumb, title, tabs) above is
          static so the global scroll-progress bar pins to the top. */}
      <div style={{ flex: "1 1 auto", minHeight: 0, display: "flex", flexDirection: "column", overflow: "hidden" }}>

      {/*
        Easy Read Listen banner removed — the Listen action lives on the
        breadcrumb row above so the student doesn't get a 64 px purple banner
        eating into the reading space. The thin scroll-progress bar still
        pins below; everything else is body content.
      */}

      {/* Thin scroll-progress bar — flows as the student reads through the lesson. */}
      <div
        style={{
          position: "sticky",
          top: 0,
          height: 3,
          width: "100%",
          background: "transparent",
          zIndex: 5,
        }}
      >
        <div
          style={{
            height: "100%",
            width: `${Math.round(scrollProgress * 100)}%`,
            background: canvasPrimary,
            transition: "width 0.1s linear",
          }}
        />
      </div>

      {/* Two-column body — main column scrolls independently, right rail is fixed within the viewport. */}
      <div
        style={{
          flex: "1 1 auto",
          minHeight: 0,
          width: "100%",
          maxWidth: 1280,
          margin: "0 auto",
          display: "flex",
          flexDirection: "row",
          gap: 24,
          alignItems: "stretch",
        }}
      >
        {/* Main column — its own scroll container. Right rail siblings to it
            with no overflow so they stay pinned within the viewport.
            `data-scroll-root` lets the layout shell's skip-to-content link
            scroll THIS element to the top (the window doesn't scroll because
            the lesson view fills the viewport). */}
        <div
          ref={mainScrollRef as (el: HTMLDivElement | null) => void}
          data-scroll-root
          style={{
            flex: "1 1 auto",
            minWidth: 0,
            height: "100%",
            overflowY: "auto",
            overflowX: "hidden",
            padding: "24px 32px",
          }}
        >
            {/* Lesson content card — full body on Lesson tab, single activity on activity tab. */}
            {(activeTabObj?.kind === "lesson" || activeTabObj?.kind === "activity") && (
            <View
              as="div"
              background="primary"
              borderWidth="small"
              borderColor="primary"
              borderRadius="medium"
              shadow="resting"
              margin="0 0 medium 0"
              style={
                isEasyRead
                  ? { borderRadius: 12, border: "1px solid #E5E7EB", boxShadow: "0 1px 3px rgba(0,0,0,0.06)" }
                  : stdRailCard
              }
            >
              <CurriculumLessonViewerProvider value={curriculumViewerContext}>
                {isEasyRead && lessonBodyFontSize && lessonBodyLineHeight ? (
                  <div
                    style={{
                      fontSize: lessonBodyFontSize,
                      lineHeight: lessonBodyLineHeight,
                    }}
                  >
                    {wrappedViewer}
                  </div>
                ) : (
                  wrappedViewer
                )}
              </CurriculumLessonViewerProvider>
            </View>
            )}

            {/* Tool launch — shown on Lesson tab and as the focused content on the Tool tab */}
            {toolUrl && (activeTabObj?.kind === "lesson" || activeTabObj?.kind === "tool") && (
              <View
                as="div"
                id="lesson-tool-activity"
                background="primary"
                borderWidth="small"
                borderColor="brand"
                borderRadius="medium"
                padding="medium"
                margin="0 0 medium 0"
                style={
                  isEasyRead
                    ? {
                        borderRadius: 12,
                        border: "1px solid #BFDBFE",
                        background: "linear-gradient(180deg, #EFF6FF 0%, #FFFFFF 40%)",
                        boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                      }
                    : {
                        ...stdRailCard,
                        borderLeft: `4px solid ${canvasPrimary}`,
                      }
                }
              >
                {completedToolSession && lesson.toolActivityConfig ? (
                  <ToolCompletionCard
                    toolType={lesson.toolActivityConfig.toolType}
                    toolLabel={toolLabel}
                    sessionId={completedToolSession.sessionId!}
                    score={completedToolSession.score}
                    completedAt={completedToolSession.completedAt}
                  />
                ) : (
                  <Flex alignItems="center" justifyItems="space-between" wrap="wrap" gap="small">
                    <Flex.Item shouldGrow shouldShrink>
                      <Heading level="h3" margin="0 0 x-small 0">
                        <Flex alignItems="center" gap="x-small">
                          <Flex.Item>
                            <ExternalLink aria-hidden style={{ width: 16, height: 16 }} />
                          </Flex.Item>
                          <Flex.Item>Tool Activity</Flex.Item>
                        </Flex>
                      </Heading>
                      <Text size="small" color="secondary">
                        Complete this lesson by launching{" "}
                        <strong>{toolLabel}</strong> and working through the activity.
                      </Text>
                    </Flex.Item>
                    <Flex.Item>
                      {lesson.toolActivityConfig?.toolType === "AI_INTERVIEW" ? (
                        <CurriculumToolLauncher
                          toolType="AI_INTERVIEW"
                          label={`Launch ${toolLabel}`}
                          lessonId={lesson.id}
                          classId={classId}
                          context={interviewLaunchContext}
                        />
                      ) : (
                        <InstButton
                          color="primary"
                          href={toolUrl}
                          onClick={() => {
                            if (lesson.toolActivityConfig) {
                              prepareSpeechCoachScript(lesson.toolActivityConfig);
                            }
                          }}
                        >
                          <ExternalLink aria-hidden style={{ width: 14, height: 14, marginRight: 6 }} />
                          Launch {toolLabel}
                        </InstButton>
                      )}
                    </Flex.Item>
                  </Flex>
                )}
              </View>
            )}

            {/* Student Journal — shown on Lesson tab and as the focused content on the Reflection tab */}
            {!hasEmbeddedJournalWidget &&
              (activeTabObj?.kind === "lesson" || activeTabObj?.kind === "journal") && (
              <View as="div" id="lesson-standalone-journal" margin="0 0 medium 0" className="scroll-mt-24">
                <LessonJournal
                  classId={classId}
                  lessonId={lesson.id}
                  activityPrompt={lesson.reflectionPrompt}
                  carryForwardLessons={carryForwardLessons}
                  readOnly={isCompleted}
                />
              </View>
            )}

            {/* Bottom navigation */}
            <View as="div" margin="medium 0 large 0">
              <Flex justifyItems="space-between" alignItems="center">
                <Flex.Item>
                  <InstButton withBackground={false} color="secondary" aria-label="Go to previous lesson" onClick={() => router.back()}>
                    ← Previous
                  </InstButton>
                </Flex.Item>
                <Flex.Item>
                  <InstButton color="primary" aria-label="Go to next lesson" onClick={() => router.push(nextUrl)}>
                    Next →
                  </InstButton>
                </Flex.Item>
              </Flex>
            </View>
        </div>{/* end main scroll column */}

        {/* Right rail — fixed within the viewport (no scroll with body). */}
        <div
          style={{
            width: isEasyRead && simpleView ? 300 : 280,
            flexShrink: 0,
            height: "100%",
            overflowY: "auto",
            overflowX: "hidden",
            padding: "24px 24px 24px 0",
          }}
        >
            {/* Lesson Progress */}
            <View
              as="div"
              background="primary"
              borderWidth="small"
              borderColor="primary"
              borderRadius="medium"
              shadow="resting"
              padding="medium"
              margin="0 0 medium 0"
              style={isEasyRead ? { borderRadius: 12, border: "1px solid #E5E7EB", boxShadow: "0 1px 3px rgba(0,0,0,0.06)", background: "#fff" } : stdRailCard}
            >
              {isEasyRead ? (
                <Heading
                  level="h3"
                  margin="0 0 x-small 0"
                  style={{
                    fontSize: simpleView ? 15 : 13,
                    letterSpacing: "0.04em",
                    textTransform: "uppercase",
                    color: "#6B7280",
                  }}
                >
                  Lesson Progress
                </Heading>
              ) : (
                <Heading level="h3" margin="0 0 x-small 0" style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>
                  Lesson Progress
                </Heading>
              )}
              {isEasyRead ? (
                <>
                  <View as="div" textAlign="center">
                    <CircularProgress
                      value={completedSectionCount}
                      max={sectionCount}
                      size={simpleView ? 132 : 120}
                    />
                  </View>
                  <View as="div" textAlign="center" margin="x-small 0 0 0">
                    <Text
                      size="small"
                      weight="bold"
                      style={{
                        color: "#059669",
                        ...(simpleView ? { fontSize: 15 } : {}),
                      }}
                    >
                      You are doing great! 🎉
                    </Text>
                  </View>
                </>
              ) : (
                <>
                  <Text size="small" style={{ display: "block", margin: "0 0 10px 0", color: "#374151", fontWeight: 500 }}>
                    {/* Audit fix: this counts h2 sections, not activity-steps; the old "X of Y activities" was misleading. */}
                    {completedSectionCount} of {sectionCount} {sectionCount === 1 ? "section" : "sections"} read
                  </Text>
                  <div
                    role="progressbar"
                    aria-valuenow={completedSectionCount}
                    aria-valuemin={0}
                    aria-valuemax={sectionCount}
                    aria-label={`${completedSectionCount} of ${sectionCount} lesson sections completed`}
                    style={{
                      height: 10,
                      borderRadius: 5,
                      background: "#E5E7EB",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        height: "100%",
                        width: `${sectionCount > 0 ? Math.min(100, (100 * completedSectionCount) / sectionCount) : 0}%`,
                        background: "#22C55E",
                        borderRadius: 5,
                        transition: "width 0.25s ease",
                      }}
                    />
                  </div>
                  <View as="div" margin="x-small 0 0 0">
                    <Text size="small" color="secondary">
                      Keep going — you&apos;re on track.
                    </Text>
                  </View>
                </>
              )}
            </View>

            {/* In This Lesson TOC — only on the Lesson tab; redundant in focused activity/tool views. */}
            {lessonSections.length > 0 && activeTabObj?.kind === "lesson" && (
              <View
                as="div"
                background="primary"
                borderWidth="small"
                borderColor="primary"
                borderRadius="medium"
                shadow="resting"
                padding="medium"
                margin="0 0 medium 0"
                style={isEasyRead ? { borderRadius: 12, border: "1px solid #E5E7EB", boxShadow: "0 1px 3px rgba(0,0,0,0.06)", background: "#fff" } : stdRailCard}
              >
                <Heading
                  level="h3"
                  margin="0 0 small 0"
                  {...(isEasyRead ? { style: { fontSize: simpleView ? 17 : 15, color: "#111827" } } : { style: { fontSize: 15, fontWeight: 700, color: "#111827" } })}
                >
                  In This Lesson
                </Heading>
                <nav aria-label="Lesson sections">
                  <ol style={{ listStyle: "none", margin: "0 -16px", padding: 0 }}>
                    {lessonSections.map((section) => {
                      const isActiveSection = section.index === activeSection + 1;
                      const activeColor = isEasyRead ? "#0770A3" : canvasPrimary;
                      const isSub = section.level === "h3";
                      return (
                        <li
                          key={section.index}
                          style={{
                            borderLeft: `3px solid ${isActiveSection ? activeColor : "transparent"}`,
                            padding: isEasyRead && simpleView
                              ? `6px 16px 6px ${isSub ? 36 : 16}px`
                              : `4px 16px 4px ${isSub ? 36 : 16}px`,
                            marginBottom: 2,
                            display: "flex",
                            alignItems: "baseline",
                            gap: 8,
                          }}
                        >
                          {/* Ordinal on h2s mirrors the in-body CSS counter so
                              the TOC row visually matches the section ribbon. */}
                          {section.ordinal != null && (
                            <span
                              aria-hidden
                              style={{
                                fontSize: 11,
                                fontWeight: 700,
                                color: isActiveSection ? activeColor : "#9CA3AF",
                                minWidth: 14,
                                fontVariantNumeric: "tabular-nums",
                              }}
                            >
                              {section.ordinal}.
                            </span>
                          )}
                          <Text
                            size="small"
                            style={{
                              color: isActiveSection ? activeColor : "#374151",
                              fontWeight: isActiveSection ? 600 : 400,
                              fontSize: isEasyRead && simpleView ? 15 : 13,
                              lineHeight: 1.4,
                              display: "block",
                              flex: 1,
                            }}
                          >
                            {section.title}
                          </Text>
                        </li>
                      );
                    })}
                  </ol>
                </nav>
              </View>
            )}

            {/* Tools — IDD: quick links + lesson tool; standard: lesson tool only */}
            {isEasyRead ? (
              <View
                as="div"
                background="primary"
                borderWidth="small"
                borderColor="primary"
                borderRadius="medium"
                shadow="resting"
                padding="medium"
                margin="0 0 medium 0"
                style={{
                  borderRadius: 12,
                  border: "1px solid #E5E7EB",
                  boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                  background: "#fff",
                }}
              >
                <Heading level="h3" margin="0 0 small 0" style={{ fontSize: simpleView ? 17 : 15, color: "#111827" }}>
                  Tools
                </Heading>
                <div style={{ display: "flex", flexDirection: "column", gap: simpleView ? 10 : 8 }}>
                  <Link
                    href="/cv-builder"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 10,
                      padding: simpleView ? "12px 14px" : "10px 12px",
                      borderRadius: 10,
                      background: "#F5F3FF",
                      border: "1px solid #DDD6FE",
                      color: "#5B21B6",
                      fontSize: simpleView ? 15 : 13,
                      fontWeight: 600,
                      textDecoration: "none",
                    }}
                  >
                    <FileSearch aria-hidden size={simpleView ? 20 : 18} style={{ flexShrink: 0 }} />
                    CV Builder
                  </Link>
                  {toolUrl && (
                    <InstButton
                      display="block"
                      color="primary"
                      href={toolUrl}
                      onClick={() => {
                        if (lesson.toolActivityConfig) prepareSpeechCoachScript(lesson.toolActivityConfig);
                      }}
                    >
                      <ExternalLink aria-hidden style={{ width: 14, height: 14, marginRight: 6 }} />
                      Launch {toolLabel}
                    </InstButton>
                  )}
                </div>
              </View>
            ) : (
              <>
                {/* "AI Coach" sidebar card removed — the LMS doesn't yet expose an AI coach surface. */}
                {/*
                 * "Downloads" placeholder card removed — we don't have a
                 * lesson-attachments feature yet, and "No files attached"
                 * was advertising a capability we don't ship.
                 */}

                {/*
                 * Related Tools is gated on the lesson's actual toolActivityConfig.
                 * No more hardcoded "CV Builder" link on every lesson — if a
                 * lesson has no tool, the card is hidden so we never advertise
                 * tools the lesson doesn't reference.
                 */}
                {toolUrl && lesson.toolActivityConfig && (
                  <View
                    as="div"
                    background="primary"
                    borderWidth="small"
                    borderColor="primary"
                    borderRadius="medium"
                    shadow="resting"
                    padding="medium"
                    margin="0 0 medium 0"
                    style={stdRailCard}
                  >
                    <Heading level="h3" margin="0 0 small 0" style={{ fontSize: 15, fontWeight: 700, color: "#111827" }}>
                      Related Tool
                    </Heading>
                    <Link
                      href={toolUrl}
                      style={{ display: "flex", alignItems: "center", gap: 10, textDecoration: "none" }}
                    >
                      <span style={{ width: 32, height: 32, borderRadius: 6, background: "#EAF3FA", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
                        <ExternalLink aria-hidden size={16} style={{ color: canvasPrimary }} />
                      </span>
                      <span style={{ minWidth: 0 }}>
                        <span style={{ display: "block", fontSize: 13, fontWeight: 600, color: "#111827" }}>{toolLabel}</span>
                        <span style={{ display: "block", fontSize: 12, color: "#6B7280" }}>Used in this lesson</span>
                      </span>
                    </Link>
                  </View>
                )}

                {/*
                 * "Lesson activity" duplicated the same launch link as the
                 * Related Tool card above; collapsed into one card so the
                 * right rail stays compact.
                 */}
              </>
            )}

            {/* Key Vocabulary */}
            {lesson.vocabulary.length > 0 && (
              <View
                as="div"
                background="primary"
                borderWidth="small"
                borderColor="primary"
                borderRadius="medium"
                shadow="resting"
                margin="0 0 medium 0"
                style={
                  isEasyRead
                    ? {
                        borderRadius: 12,
                        border: "1px solid #E5E7EB",
                        boxShadow: "0 1px 3px rgba(0,0,0,0.06)",
                        background: "#fff",
                        overflow: "hidden",
                      }
                    : { ...stdRailCard, overflow: "hidden" }
                }
              >
                <View as="div" padding="small medium" borderWidth="0 0 small 0" borderColor="primary">
                  <Heading level="h3" margin="0" style={!isEasyRead ? { fontSize: 15, fontWeight: 700 } : undefined}>
                    <Flex alignItems="center" gap="x-small">
                      <Flex.Item>
                        <BookOpen aria-hidden style={{ width: 14, height: 14, color: "#6B7280" }} />
                      </Flex.Item>
                      <Flex.Item>Key Vocabulary</Flex.Item>
                    </Flex>
                  </Heading>
                </View>
                <View as="div" padding="small medium">
                  <List isUnstyled margin="0" itemSpacing="x-small">
                    {lesson.vocabulary.map((term, i) => (
                      <List.Item key={i}>
                        <Flex alignItems="start" gap="x-small">
                          <Flex.Item>
                            <Text size="x-small" color="secondary" as="span">
                              {String(i + 1).padStart(2, "0")}
                            </Text>
                          </Flex.Item>
                          <Flex.Item shouldGrow>
                            <Text size="small">{term}</Text>
                          </Flex.Item>
                        </Flex>
                      </List.Item>
                    ))}
                  </List>
                </View>
              </View>
            )}

            {/* "Take a Break" sidebar card removed at product request. */}
        </div>{/* end right rail */}
      </div>{/* end two-column row */}

      </div>{/* end lesson body */}
    </div>
  );

  // Hoist the LessonWorkspaceProvider so both the embedded Plate journal
  // widgets (inside CurriculumViewer) and the standalone LessonJournal
  // rendered as a sibling share one workspace query/cache. Skip the
  // provider in view-as-student preview (no student session).
  return viewAsStudent ? (
    lessonBody
  ) : (
    <LessonWorkspaceProvider classId={classId} lessonId={lesson.id}>
      {lessonBody}
    </LessonWorkspaceProvider>
  );
}

// ─── Teacher lesson view ──────────────────────────────────────────────────────

function TeacherLessonView({
  lesson,
  classId,
  unitTitle,
  returnTo,
  viewAsStudent = false,
  carryForwardLessons = [],
}: LessonViewClientProps) {
  const router = useRouter();
  const [isCompleted, setIsCompleted] = useState(lesson.isCompleted);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [completionError, setCompletionError] = useState<string | null>(null);

  const plateInstructionContent = useMemo(
    () =>
      Array.isArray(lesson.instructionContent) ? lesson.instructionContent : [],
    [lesson.instructionContent],
  );

  const [lessonUrl, setLessonUrl] = useState(returnTo);
  useEffect(() => {
    setLessonUrl(window.location.pathname + window.location.search);
  }, []);

  const toolSession = useToolSession(classId, lesson.id, lesson.toolActivityConfig);
  useSpeechCoachScript(classId, lesson.id, lesson.toolActivityConfig, lessonUrl);

  const toolUrl =
    lesson.toolActivityConfig &&
    lesson.toolActivityConfig.toolType !== "NONE"
      ? buildToolUrl(lesson.toolActivityConfig, classId, lesson.id, lessonUrl)
      : null;

  const toolLabel =
    lesson.toolActivityConfig
      ? TOOL_DISPLAY_NAMES[lesson.toolActivityConfig.toolType] ?? "Launch Tool"
      : "Launch Tool";

  const curriculumViewerContext = useMemo(
    () => ({
      classId,
      lessonId: lesson.id,
      isTeacher: true,
      isStudentPreview: viewAsStudent,
      lessonJournalActivityPrompt: lesson.reflectionPrompt,
      lessonJournalCarryForwardLessons: carryForwardLessons,
      lessonJournalReadOnly: isCompleted,
      resolveToolLaunchUrl: (toolType: string) => {
        const base = lesson.toolActivityConfig;
        const cfg: ToolActivityConfig =
          base && base.toolType === toolType
            ? base
            : { toolType: toolType as CurriculumToolType, additionalParams: {} };
        if (!cfg || cfg.toolType === "NONE" || cfg.toolType === "ALL") return "";
        return buildToolUrl(cfg, classId, lesson.id, lessonUrl);
      },
      toolActivityConfig: lesson.toolActivityConfig ?? null,
      toolSession,
    }),
    [
      viewAsStudent,
      lesson.toolActivityConfig,
      lesson.id,
      lesson.reflectionPrompt,
      carryForwardLessons,
      isCompleted,
      classId,
      lessonUrl,
      toolSession,
    ],
  );

  const completedToolSession =
    toolSession?.status === "COMPLETED" && toolSession.sessionId
      ? toolSession
      : null;

  const interviewLaunchContext =
    lesson.toolActivityConfig?.toolType === "AI_INTERVIEW"
      ? {
          targetRole: lesson.toolActivityConfig.jobRole?.trim() || "General Interview",
          industry: lesson.toolActivityConfig.careerCluster?.trim() || "General",
          questionFocus:
            lesson.toolActivityConfig.additionalParams?.questionFocus?.trim() ||
            lesson.objective?.trim() ||
            lesson.title,
        }
      : undefined;

  async function handleComplete() {
    setIsSubmitting(true);
    setCompletionError(null);
    try {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/lessons/${lesson.id}/complete`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        },
      );
      if (!res.ok) throw new Error("Failed to complete lesson");
      setIsCompleted(true);
    } catch {
      setCompletionError("Unable to complete lesson. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  const curriculumViewer = (
    <CurriculumViewer key={lesson.id} content={plateInstructionContent} />
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Breadcrumb */}
      <div className="border-b border-border bg-white px-6 py-3">
        <nav className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Link href="/curriculum" className="hover:text-foreground transition-colors">
            Curriculum
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <Link href={returnTo} className="hover:text-foreground transition-colors">
            {unitTitle}
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="text-foreground font-medium truncate max-w-[200px]">
            {lesson.title}
          </span>
        </nav>
      </div>

      {/* Page header */}
      <div className="border-b border-border bg-white px-6 py-5">
        <div className="max-w-7xl mx-auto flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex-1 min-w-0">
            <h1 className="text-2xl font-semibold text-foreground leading-snug">
              {lesson.title}
            </h1>
            {lesson.objective && (
              <p className="mt-1 text-sm text-muted-foreground line-clamp-2">
                {lesson.objective}
              </p>
            )}
          </div>
          <div className="flex items-center gap-3 shrink-0 mt-1">
            {isCompleted && (
              <Badge variant="secondary" className="bg-green-50 text-green-700 border-green-200">
                <CheckCircle className="h-3.5 w-3.5 mr-1" />
                Completed
              </Badge>
            )}
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <Clock className="h-4 w-4" />
              <span>{lesson.durationMinutes} min</span>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link href="?viewAs=student">
                <Eye className="mr-2 h-3.5 w-3.5" />
                View As Student
              </Link>
            </Button>
            <Button variant="outline" size="sm" asChild>
              <Link href={`/curriculum/manage/classes/${classId}/lessons/${lesson.id}/edit`}>
                <Pencil className="mr-2 h-3.5 w-3.5" />
                Edit Lesson
              </Link>
            </Button>
          </div>
        </div>
      </div>

      {/* Student preview banner */}
      {viewAsStudent && (
        <div className="bg-amber-50 border-b border-amber-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm text-amber-800">
              <Eye className="h-4 w-4" />
              <span className="font-medium">Student Preview</span>
              <span className="text-amber-600">— This is a readonly preview of the student experience</span>
            </div>
            <Button variant="outline" size="sm" asChild>
              <Link href={`/curriculum/classes/${classId}/lessons/${lesson.id}`}>
                <X className="mr-2 h-3.5 w-3.5" />
                Exit Student View
              </Link>
            </Button>
          </div>
        </div>
      )}

      {/* Two-column layout */}
      <div className="max-w-7xl mx-auto px-4 py-8 sm:px-6">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          {/* Main content column */}
          <div className="flex-1 min-w-0 flex flex-col gap-6">
            {/* Lesson content */}
            <div className="rounded-xl border border-border bg-white shadow-sm overflow-hidden">
              <div className="flex items-center gap-2 px-6 py-4 border-b border-border">
                <BookOpen className="h-4 w-4 text-muted-foreground" />
                <span className="text-sm font-medium text-foreground">Lesson Content</span>
              </div>
              <div className="px-6 py-6">
                <CurriculumLessonViewerProvider value={curriculumViewerContext}>
                  {curriculumViewer}
                </CurriculumLessonViewerProvider>
              </div>
            </div>

            {/* Tool launch section */}
            {toolUrl && (
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-6">
                {completedToolSession && lesson.toolActivityConfig ? (
                  <ToolCompletionCard
                    toolType={lesson.toolActivityConfig.toolType}
                    toolLabel={toolLabel}
                    sessionId={completedToolSession.sessionId!}
                    score={completedToolSession.score}
                    completedAt={completedToolSession.completedAt}
                  />
                ) : (
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-col gap-1">
                      <div className="flex items-center gap-2">
                        <ExternalLink className="h-4 w-4 text-primary" />
                        <span className="text-sm font-semibold text-primary">Tool Activity</span>
                      </div>
                      <p className="text-sm text-foreground">
                        Complete this lesson by launching{" "}
                        <span className="font-medium">{toolLabel}</span> and working through the activity.
                      </p>
                    </div>
                    {lesson.toolActivityConfig?.toolType === "AI_INTERVIEW" ? (
                      <CurriculumToolLauncher
                        toolType="AI_INTERVIEW"
                        label={`Launch ${toolLabel}`}
                        lessonId={lesson.id}
                        classId={classId}
                        context={interviewLaunchContext}
                      />
                    ) : (
                      <Button
                        asChild
                        className="shrink-0"
                        onClick={() => {
                          if (lesson.toolActivityConfig) {
                            prepareSpeechCoachScript(lesson.toolActivityConfig);
                          }
                        }}
                      >
                        <Link href={toolUrl}>
                          <ExternalLink className="h-4 w-4 mr-2" />
                          Launch {toolLabel}
                        </Link>
                      </Button>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Complete / Back button */}
            <div className="flex flex-col items-end gap-2">
              {completionError && (
                <p className="text-sm text-red-600" role="alert">{completionError}</p>
              )}
              {isCompleted ? (
                <Button variant="outline" onClick={() => router.push(returnTo)}>
                  Back to Week
                </Button>
              ) : (
                <Button onClick={handleComplete} disabled={isSubmitting}>
                  {isSubmitting ? "Saving..." : "Complete & Continue"}
                </Button>
              )}
            </div>
          </div>

          {/* Sidebar column */}
          <div className="w-full lg:w-[280px] shrink-0 flex flex-col gap-4 lg:sticky lg:top-24">
            {lesson.vocabulary.length > 0 && (
              <div className="rounded-xl border border-border bg-white shadow-sm overflow-hidden">
                <div className="flex items-center gap-2 px-4 py-3.5 border-b border-border">
                  <BookOpen className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-semibold text-foreground">Key Vocabulary</span>
                </div>
                <ol className="px-4 py-4 flex flex-col gap-2 list-none m-0">
                  {lesson.vocabulary.map((term, i) => (
                    <li key={i} className="flex items-start gap-2.5 text-sm">
                      <span className="text-xs font-mono text-muted-foreground w-5 shrink-0 pt-px">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span className="text-foreground">{term}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {lesson.teksObjective && (
              <div className="rounded-xl border border-border bg-white shadow-sm overflow-hidden">
                <div className="flex items-center gap-2 px-4 py-3.5 border-b border-border">
                  <GraduationCap className="h-4 w-4 text-muted-foreground" />
                  <span className="text-sm font-semibold text-foreground">TEKS Alignment</span>
                </div>
                <div className="px-4 py-4 flex flex-col gap-2">
                  {lesson.teksCode && (
                    <Badge variant="outline" className="w-fit text-xs font-mono">
                      {lesson.teksCode}
                    </Badge>
                  )}
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {lesson.teksObjective}
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Public dispatcher ────────────────────────────────────────────────────────

export function LessonViewClient({
  lesson,
  classId,
  className,
  unitTitle,
  returnTo,
  nextUrl,
  isTeacher = false,
  viewAsStudent = false,
  carryForwardLessons = [],
  points,
  readingLevel,
  easyReadLessonUi = false,
}: LessonViewClientProps) {
  const effectiveIsTeacher = isTeacher && !viewAsStudent;
  if (!effectiveIsTeacher) {
    return (
      <StudentLessonView
        lesson={lesson}
        classId={classId}
        className={className}
        unitTitle={unitTitle}
        returnTo={returnTo}
        nextUrl={nextUrl}
        carryForwardLessons={carryForwardLessons}
        viewAsStudent={viewAsStudent}
        points={points}
        readingLevel={readingLevel}
        easyReadLessonUi={easyReadLessonUi}
      />
    );
  }
  return (
    <TeacherLessonView
      lesson={lesson}
      classId={classId}
      unitTitle={unitTitle}
      returnTo={returnTo}
      nextUrl={nextUrl}
      isTeacher={isTeacher}
      viewAsStudent={viewAsStudent}
      carryForwardLessons={carryForwardLessons}
    />
  );
}
