"use client";

import {
  useState,
  useEffect,
  useMemo,
  useCallback,
  useRef,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Empty } from "@/components/ui/empty";
import { Progress } from "@/components/ui/progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  AlertTriangle,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  FileQuestion,
  Loader2,
  PlayCircle,
  Sparkles,
  SkipForward,
} from "lucide-react";
import {
  curriculumKeys,
  requestAssessmentGeneration,
  requestLessonGeneration,
  useAllCurriculumRows,
} from "@/lib/curriculum/admin-queries";
import {
  ALL_GRADES_VALUE,
  useCurriculum,
} from "./CurriculumContext";
import {
  buildGenerationTargets,
  type CurriculumGenerationTarget,
} from "./generate-scope";

interface LessonLog {
  unit: number;
  week: number;
  lesson: number;
  title: string;
  status: string;
  message: string;
  durationMs?: number;
  timestamp: number;
}

interface BulkRunResult {
  key: string;
  label: string;
  status: "queued" | "error";
  message: string;
}

const TOOL_LABELS: Record<string, string> = {
  NONE: "No Tool",
  CV_ANALYSIS: "CV Analysis",
  CV_BUILDER: "CV Builder",
  AI_INTERVIEW: "AI Interview",
  SPEECH_COACH: "Speech Coach",
  WORK_SIMULATION: "Work Simulation",
  ALL: "All Tools",
};

function formatFamilySlug(slug: string) {
  const map: Record<string, string> = {
    "36-weeks": "36-Week",
    "36-weeks-quarterly": "36-Week (Quarterly)",
    "52-weeks": "52-Week",
    "32-weeks-semester": "32-Week (Semester)",
  };
  return map[slug] ?? slug;
}

function buildTargetLabel(target: CurriculumGenerationTarget) {
  return `${target.name} · Grade ${target.grade}`;
}

function StatusIcon({ status }: { status: string }) {
  switch (status) {
    case "complete":
      return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />;
    case "generating":
    case "validating":
    case "converting":
    case "persisting":
      return <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />;
    case "error":
      return <AlertTriangle className="h-3.5 w-3.5 text-red-500" />;
    case "warning":
      return <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />;
    case "skipped":
      return <SkipForward className="h-3.5 w-3.5 text-muted-foreground" />;
    default:
      return <Clock className="h-3.5 w-3.5 text-muted-foreground" />;
  }
}

function StatusBadge({ target }: { target: CurriculumGenerationTarget }) {
  if (!target.currentRow) {
    return (
      <Badge
        variant="outline"
        className="border-dashed text-muted-foreground"
      >
        New
      </Badge>
    );
  }

  if (target.currentRow.lessonCount < target.totalLessons) {
    return (
      <Badge
        variant="outline"
        className="border-amber-200 bg-amber-50 text-amber-700"
      >
        Partial
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className="border-emerald-200 bg-emerald-50 text-emerald-700"
    >
      Complete
    </Badge>
  );
}

export function GenerateClient() {
  const {
    templates,
    selectedFamily,
    selectedDays,
    selectedGrade,
    selectedIddMode,
  } = useCurriculum();

  const queryClient = useQueryClient();
  const { data: curriculumRows = [] } = useAllCurriculumRows(null, null);

  const [isGeneratingLessons, setIsGeneratingLessons] = useState(false);
  const [isGeneratingQuiz, setIsGeneratingQuiz] = useState(false);
  const [isGeneratingTest, setIsGeneratingTest] = useState(false);
  const [bulkActionLabel, setBulkActionLabel] = useState<string | null>(null);
  const [bulkCompleted, setBulkCompleted] = useState(0);
  const [bulkTotal, setBulkTotal] = useState(0);
  const [bulkResults, setBulkResults] = useState<BulkRunResult[]>([]);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [progress, setProgress] = useState(0);
  const [summary, setSummary] = useState("");
  const [logs, setLogs] = useState<LessonLog[]>([]);
  const [error, setError] = useState<string | null>(null);

  const eventSourceRef = useRef<EventSource | null>(null);
  const logsEndRef = useRef<HTMLDivElement>(null);

  const scopeTargets = useMemo(
    () =>
      buildGenerationTargets(templates, curriculumRows, {
        family: selectedFamily,
        days: selectedDays,
        grade: selectedGrade,
        iddMode: selectedIddMode,
      }),
    [
      templates,
      curriculumRows,
      selectedFamily,
      selectedDays,
      selectedGrade,
      selectedIddMode,
    ],
  );

  const selectedTargets = useMemo(() => {
    const keySet = new Set(selectedKeys);
    return scopeTargets.filter((target) => keySet.has(target.key));
  }, [scopeTargets, selectedKeys]);

  const isRunning =
    isGeneratingLessons ||
    isGeneratingQuiz ||
    isGeneratingTest ||
    bulkActionLabel !== null;

  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [logs]);

  useEffect(() => {
    setSelectedKeys((previous) => {
      const allowedKeys = new Set(scopeTargets.map((target) => target.key));
      const next = previous.filter((key) => allowedKeys.has(key));

      if (next.length > 0) {
        return next;
      }

      if (scopeTargets.length === 1) {
        return [scopeTargets[0].key];
      }

      return next;
    });
  }, [scopeTargets]);

  useEffect(() => {
    return () => {
      eventSourceRef.current?.close();
    };
  }, []);

  const resetRunState = useCallback(() => {
    setProgress(0);
    setSummary("");
    setLogs([]);
    setError(null);
  }, []);

  const openStream = useCallback(
    (workflowId: string, runId: string, onDone: () => void) => {
      eventSourceRef.current?.close();

      const source = new EventSource(
        `/api/admin/curriculum/generate/stream?workflowId=${workflowId}&runId=${runId}`,
      );
      eventSourceRef.current = source;

      source.addEventListener("message", (event) => {
        try {
          const data = JSON.parse(event.data) as Record<string, unknown>;

          if (data.type === "curriculum_progress") {
            const progressEvent = data as {
              progressPercent: number;
              message: string;
            };
            setProgress(progressEvent.progressPercent);
            setSummary(progressEvent.message);
          }

          if (data.type === "curriculum_lesson_status") {
            const lessonEvent = data as {
              unit: number;
              week: number;
              lesson: number;
              title: string;
              status: string;
              message: string;
              durationMs?: number;
            };
            setLogs((previous) => [
              ...previous,
              { ...lessonEvent, timestamp: Date.now() },
            ]);
            if (
              lessonEvent.status === "complete" ||
              lessonEvent.status === "skipped"
            ) {
              setProgress((previous) => Math.min(previous + 5, 99));
            }
          }

          if (data.type === "curriculum_complete") {
            const completeEvent = data as {
              generated: number;
              skipped: number;
              failed: number;
            };
            setProgress(100);
            setSummary(
              `Done: ${completeEvent.generated} created, ${completeEvent.skipped} skipped, ${completeEvent.failed} failed`,
            );
            onDone();
            source.close();
            queryClient.invalidateQueries({
              queryKey: curriculumKeys.all,
            });
          }
        } catch {
          // Ignore keepalive frames and malformed messages.
        }
      });

      source.addEventListener("error", () => {
        source.close();
        setError(
          "Connection lost. Check the Inngest dashboard for status.",
        );
        onDone();
      });
    },
    [queryClient],
  );

  const runSingleLessonGeneration = useCallback(
    async (target: CurriculumGenerationTarget) => {
      resetRunState();
      setBulkActionLabel(null);
      setBulkResults([]);
      setBulkCompleted(0);
      setBulkTotal(0);
      setIsGeneratingLessons(true);

      try {
        const result = await requestLessonGeneration({
          slug: target.slug,
          grade: target.grade,
          familySlug: target.familySlug,
          daysPerWeek: target.daysPerWeek,
          iddMode: target.iddMode,
        });

        setSummary(
          `Creating ${buildTargetLabel(target)} · ${target.totalLessons} lessons queued`,
        );

        openStream(result.workflowId, result.runId, () =>
          setIsGeneratingLessons(false),
        );
      } catch (runError) {
        setError(
          runError instanceof Error ? runError.message : "Unknown error",
        );
        setIsGeneratingLessons(false);
      }
    },
    [openStream, resetRunState],
  );

  const runSingleAssessmentGeneration = useCallback(
    async (
      target: CurriculumGenerationTarget,
      type: "quiz" | "test",
    ) => {
      resetRunState();
      setBulkActionLabel(null);
      setBulkResults([]);
      setBulkCompleted(0);
      setBulkTotal(0);

      if (type === "quiz") {
        setIsGeneratingQuiz(true);
      } else {
        setIsGeneratingTest(true);
      }

      try {
        const result = await requestAssessmentGeneration({
          slug: target.slug,
          grade: target.grade,
          version: target.currentRow?.version ?? 1,
          type,
          familySlug: target.familySlug,
          daysPerWeek: target.daysPerWeek,
          iddMode: target.iddMode,
        });

        toast.success(
          `${type === "quiz" ? "Quiz" : "Test"} creation queued for ${buildTargetLabel(target)} (${result.triggered ?? 0}/${result.totalGroups ?? 0})`,
        );

        queryClient.invalidateQueries({
          queryKey: curriculumKeys.all,
        });
      } catch (runError) {
        const message =
          runError instanceof Error ? runError.message : "Unknown error";
        setError(message);
        toast.error(message);
      } finally {
        if (type === "quiz") {
          setIsGeneratingQuiz(false);
        } else {
          setIsGeneratingTest(false);
        }
      }
    },
    [queryClient, resetRunState],
  );

  const runBulkAction = useCallback(
    async (type: "lessons" | "quiz" | "test") => {
      if (selectedTargets.length === 0) {
        toast.error("Select at least one curriculum first.");
        return;
      }

      if (selectedTargets.length === 1) {
        const target = selectedTargets[0];
        if (type === "lessons") {
          await runSingleLessonGeneration(target);
        } else {
          await runSingleAssessmentGeneration(target, type);
        }
        return;
      }

      resetRunState();

      const actionLabel =
        type === "lessons"
          ? "Creating lessons"
          : type === "quiz"
            ? "Creating quizzes"
            : "Creating tests";

      setBulkActionLabel(actionLabel);
      setBulkCompleted(0);
      setBulkTotal(selectedTargets.length);
      setBulkResults([]);

      const nextResults: BulkRunResult[] = [];

      for (const [index, target] of selectedTargets.entries()) {
        try {
          if (type === "lessons") {
            const result = await requestLessonGeneration({
              slug: target.slug,
              grade: target.grade,
              familySlug: target.familySlug,
              daysPerWeek: target.daysPerWeek,
              iddMode: target.iddMode,
            });

            nextResults.push({
              key: target.key,
              label: buildTargetLabel(target),
              status: "queued",
              message: `Queued (${result.runId})`,
            });
          } else {
            const result = await requestAssessmentGeneration({
              slug: target.slug,
              grade: target.grade,
              version: target.currentRow?.version ?? 1,
              type,
              familySlug: target.familySlug,
              daysPerWeek: target.daysPerWeek,
              iddMode: target.iddMode,
            });

            nextResults.push({
              key: target.key,
              label: buildTargetLabel(target),
              status: "queued",
              message: `${result.triggered ?? 0}/${result.totalGroups ?? 0} groups queued`,
            });
          }
        } catch (runError) {
          nextResults.push({
            key: target.key,
            label: buildTargetLabel(target),
            status: "error",
            message:
              runError instanceof Error ? runError.message : "Unknown error",
          });
        }

        setBulkResults([...nextResults]);
        setBulkCompleted(index + 1);
      }

      const failureCount = nextResults.filter(
        (result) => result.status === "error",
      ).length;
      const successCount = nextResults.length - failureCount;

      if (failureCount === 0) {
        toast.success(`${actionLabel}: ${successCount} curricula queued.`);
      } else {
        toast.error(
          `${actionLabel}: ${successCount} queued, ${failureCount} failed.`,
        );
      }

      queryClient.invalidateQueries({
        queryKey: curriculumKeys.all,
      });

      setBulkActionLabel(null);
    },
    [
      queryClient,
      resetRunState,
      runSingleAssessmentGeneration,
      runSingleLessonGeneration,
      selectedTargets,
    ],
  );

  const hasPartialSelected = useMemo(
    () =>
      selectedTargets.some(
        (t) =>
          t.currentRow &&
          t.currentRow.lessonCount > 0 &&
          t.currentRow.lessonCount < t.totalLessons,
      ),
    [selectedTargets],
  );

  const runResume = useCallback(
    async () => {
      if (selectedTargets.length === 0) {
        toast.error("Select at least one curriculum to resume.");
        return;
      }

      // Filter to only partial targets
      const partialTargets = selectedTargets.filter(
        (t) =>
          t.currentRow &&
          t.currentRow.lessonCount > 0 &&
          t.currentRow.lessonCount < t.totalLessons,
      );

      if (partialTargets.length === 0) {
        toast.error("No partial curricula to resume.");
        return;
      }

      if (partialTargets.length === 1) {
        // Single target — use streaming view
        const target = partialTargets[0];
        resetRunState();
        setBulkActionLabel(null);
        setBulkResults([]);
        setBulkCompleted(0);
        setBulkTotal(0);
        setIsGeneratingLessons(true);

        try {
          const result = await requestLessonGeneration({
            slug: target.slug,
            grade: target.grade,
            familySlug: target.familySlug,
            daysPerWeek: target.daysPerWeek,
            iddMode: target.iddMode,
            version: target.currentRow?.version,
          });

          const remaining =
            target.totalLessons - (target.currentRow?.lessonCount ?? 0);
          setSummary(
            `Resuming ${buildTargetLabel(target)} · ~${remaining} lessons remaining`,
          );

          openStream(result.workflowId, result.runId, () =>
            setIsGeneratingLessons(false),
          );
        } catch (runError) {
          setError(
            runError instanceof Error ? runError.message : "Unknown error",
          );
          setIsGeneratingLessons(false);
        }
        return;
      }

      // Multiple targets — bulk mode
      resetRunState();
      setBulkActionLabel("Resuming lessons");
      setBulkCompleted(0);
      setBulkTotal(partialTargets.length);
      setBulkResults([]);

      const nextResults: BulkRunResult[] = [];

      for (const [index, target] of partialTargets.entries()) {
        try {
          const result = await requestLessonGeneration({
            slug: target.slug,
            grade: target.grade,
            familySlug: target.familySlug,
            daysPerWeek: target.daysPerWeek,
            iddMode: target.iddMode,
            version: target.currentRow?.version,
          });

          nextResults.push({
            key: target.key,
            label: buildTargetLabel(target),
            status: "queued",
            message: `Queued (${result.runId})`,
          });
        } catch (runError) {
          nextResults.push({
            key: target.key,
            label: buildTargetLabel(target),
            status: "error",
            message:
              runError instanceof Error ? runError.message : "Unknown error",
          });
        }

        setBulkResults([...nextResults]);
        setBulkCompleted(index + 1);
      }

      const failureCount = nextResults.filter((r) => r.status === "error").length;
      const successCount = nextResults.length - failureCount;

      if (failureCount === 0) {
        toast.success(`Resumed: ${successCount} curricula queued.`);
      } else {
        toast.error(`Resumed: ${successCount} queued, ${failureCount} failed.`);
      }

      queryClient.invalidateQueries({ queryKey: curriculumKeys.all });
      setBulkActionLabel(null);
    },
    [queryClient, openStream, resetRunState, selectedTargets],
  );

  const allSelected =
    scopeTargets.length > 0 && selectedTargets.length === scopeTargets.length;
  const someSelected =
    selectedTargets.length > 0 && selectedTargets.length < scopeTargets.length;

  const activityProgress = bulkTotal > 0
    ? Math.round((bulkCompleted / bulkTotal) * 100)
    : progress;

  if (scopeTargets.length === 0) {
    const gradeLabel =
      selectedGrade === ALL_GRADES_VALUE
        ? "all grades"
        : `Grade ${selectedGrade}`;

    return (
      <Empty>
        No curricula match the current filters for {gradeLabel}.
      </Empty>
    );
  }

  return (
    <div className="space-y-4">
      {error ? (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {(isRunning || progress > 0) && (
        <div className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3">
          <div className="mb-2 flex items-center justify-between text-sm">
            <span className="font-medium">
              {bulkActionLabel || summary || "Creating..."}
            </span>
            <span className="text-muted-foreground">
              {bulkTotal > 0
                ? `${bulkCompleted} / ${bulkTotal}`
                : `${progress}%`}
            </span>
          </div>
          <Progress value={activityProgress} />
          {bulkTotal === 0 && summary ? (
            <p className="mt-2 text-xs text-muted-foreground">{summary}</p>
          ) : null}
          {bulkResults.length > 0 ? (
            <div className="mt-3 space-y-1">
              {bulkResults.map((result) => (
                <div
                  key={result.key}
                  className="flex items-center justify-between text-xs"
                >
                  <span className="truncate text-muted-foreground">
                    {result.label}
                  </span>
                  {result.status === "queued" ? (
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-500" />
                  )}
                </div>
              ))}
            </div>
          ) : null}
        </div>
      )}

      <Card>
        <div className="space-y-3 px-5 pt-5 pb-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm text-muted-foreground">
              {scopeTargets.length}{" "}
              {scopeTargets.length === 1 ? "curriculum" : "curricula"}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                onClick={() => void runBulkAction("lessons")}
                disabled={isRunning || selectedTargets.length === 0}
              >
                {isGeneratingLessons ||
                bulkActionLabel === "Creating lessons" ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="mr-1.5 h-3.5 w-3.5" />
                )}
                Create Lessons
              </Button>
              {hasPartialSelected && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void runResume()}
                  disabled={isRunning}
                  className="border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100"
                >
                  {isGeneratingLessons && bulkActionLabel === null ? (
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <PlayCircle className="mr-1.5 h-3.5 w-3.5" />
                  )}
                  Resume
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => void runBulkAction("quiz")}
                disabled={isRunning || selectedTargets.length === 0}
              >
                {isGeneratingQuiz ||
                bulkActionLabel === "Creating quizzes" ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileQuestion className="mr-1.5 h-3.5 w-3.5" />
                )}
                Quizzes
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => void runBulkAction("test")}
                disabled={isRunning || selectedTargets.length === 0}
              >
                {isGeneratingTest ||
                bulkActionLabel === "Creating tests" ? (
                  <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileQuestion className="mr-1.5 h-3.5 w-3.5" />
                )}
                Tests
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
            <div className="flex items-center gap-2">
              <Checkbox
                checked={
                  allSelected
                    ? true
                    : someSelected
                      ? "indeterminate"
                      : false
                }
                aria-label="Select all"
                onCheckedChange={(checked) =>
                  setSelectedKeys(
                    checked
                      ? scopeTargets.map((target) => target.key)
                      : [],
                  )
                }
                disabled={isRunning}
              />
              <span className="text-muted-foreground">
                {selectedTargets.length > 0
                  ? `${selectedTargets.length} selected`
                  : "Select all"}
              </span>
            </div>
            {selectedTargets.length > 0 ? (
              <Button
                variant="ghost"
                size="sm"
                className="h-auto px-1.5 py-0.5 text-xs"
                onClick={() => setSelectedKeys([])}
                disabled={isRunning}
              >
                Clear
              </Button>
            ) : null}
          </div>
        </div>

        <Separator />

        <div className="hidden items-center gap-3 border-b px-5 py-2 text-xs font-medium text-muted-foreground sm:flex">
          <div className="w-6" />
          <div className="min-w-0 flex-1">Curriculum</div>
          <div className="w-14 text-center">Grade</div>
          <div className="w-20 text-center">Lessons</div>
          <div className="w-20 text-center">Status</div>
          <div className="w-5" />
        </div>

        <CardContent className="p-0">
          <Accordion type="multiple">
            {scopeTargets.map((target) => {
              const isChecked = selectedKeys.includes(target.key);

              return (
                <AccordionItem
                  key={target.key}
                  value={target.key}
                  className="border-b last:border-b-0"
                >
                  <div
                    className={cn(
                      "flex items-center gap-3 px-5",
                      isChecked && "bg-primary/5",
                    )}
                  >
                    <Checkbox
                      checked={isChecked}
                      aria-label={`Select ${target.name}`}
                      onCheckedChange={(checked) =>
                        setSelectedKeys((previous) =>
                          checked
                            ? [...new Set([...previous, target.key])]
                            : previous.filter(
                                (key) => key !== target.key,
                              ),
                        )
                      }
                      disabled={isRunning}
                    />
                    <AccordionTrigger className="flex-1 py-3 hover:no-underline">
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-foreground">
                            {target.name}
                          </p>
                          <p className="mt-0.5 truncate text-xs text-muted-foreground sm:hidden">
                            Grade {target.grade} ·{" "}
                            {target.currentRow?.lessonCount ?? 0}/
                            {target.totalLessons} lessons
                          </p>
                        </div>
                        <div className="hidden w-14 justify-center sm:flex">
                          <Badge variant="secondary" className="text-xs">
                            G{target.grade}
                          </Badge>
                        </div>
                        <div className="hidden w-20 text-center text-sm sm:block">
                          <span className="text-foreground">
                            {target.currentRow?.lessonCount ?? 0}
                          </span>
                          <span className="text-muted-foreground">
                            /{target.totalLessons}
                          </span>
                        </div>
                        <div className="hidden w-20 justify-center sm:flex">
                          <StatusBadge target={target} />
                        </div>
                      </div>
                    </AccordionTrigger>
                  </div>

                  <AccordionContent className="px-5 pb-4">
                    <div className="ml-9 space-y-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <Badge variant="outline" className="font-normal">
                          {formatFamilySlug(target.familySlug)}
                        </Badge>
                        <Badge variant="outline" className="font-normal">
                          {target.daysPerWeek} days/week
                        </Badge>
                        {target.iddMode ? (
                          <Badge
                            variant="outline"
                            className="border-amber-200 bg-amber-50 font-normal text-amber-700"
                          >
                            IDD
                          </Badge>
                        ) : null}
                        <span className="text-muted-foreground">·</span>
                        <span className="text-muted-foreground">
                          Quizzes: {target.currentRow?.quizCount ?? 0}
                        </span>
                        <span className="text-muted-foreground">
                          Tests: {target.currentRow?.testCount ?? 0}
                        </span>
                      </div>

                      <Accordion type="multiple">
                        {target.template.units.map((unit) => (
                          <AccordionItem
                            key={unit.order}
                            value={`unit-${unit.order}`}
                            className="border-b-0"
                          >
                            <AccordionTrigger className="py-2 hover:no-underline">
                              <div className="flex items-center gap-2">
                                <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-primary/10 text-xs font-bold text-primary">
                                  {unit.order}
                                </div>
                                <span className="text-sm font-medium">
                                  {unit.name}
                                </span>
                                <span className="text-xs text-muted-foreground">
                                  {unit.weekCount}w · {unit.lessonCount}l
                                </span>
                                {unit.toolType !== "NONE" ? (
                                  <Badge
                                    variant="outline"
                                    className="h-5 px-1.5 text-[10px] font-normal"
                                  >
                                    {TOOL_LABELS[unit.toolType] ??
                                      unit.toolType}
                                  </Badge>
                                ) : null}
                              </div>
                            </AccordionTrigger>

                            <AccordionContent className="pb-1 pl-1">
                              {unit.description ? (
                                <p className="mb-2 ml-8 text-xs text-muted-foreground">
                                  {unit.description}
                                </p>
                              ) : null}

                              <div className="ml-4 space-y-1">
                                {unit.weeks.map((week) => (
                                  <div key={week.weekNumber}>
                                    <div className="flex items-center gap-2 rounded-md px-3 py-1">
                                      <Calendar className="h-3 w-3 shrink-0 text-muted-foreground" />
                                      <span className="text-xs font-medium text-foreground">
                                        Week {week.weekNumber}: {week.title}
                                      </span>
                                    </div>

                                    <div className="ml-5 space-y-0.5">
                                      {week.lessons.map((lesson) => (
                                        <div
                                          key={lesson.order}
                                          className="group flex items-start gap-2 rounded-md px-3 py-1 hover:bg-secondary/20"
                                        >
                                          <BookOpen className="mt-0.5 h-3 w-3 shrink-0 text-muted-foreground/60" />
                                          <div className="min-w-0 flex-1">
                                            <div className="flex items-baseline gap-2">
                                              <span className="text-xs font-medium text-foreground">
                                                {lesson.title}
                                              </span>
                                              <span className="shrink-0 text-[10px] text-muted-foreground">
                                                {lesson.teksCode}
                                              </span>
                                            </div>
                                            <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100">
                                              {lesson.objective}
                                            </p>
                                          </div>
                                          {lesson.durationMinutes ? (
                                            <span className="shrink-0 text-[10px] text-muted-foreground">
                                              {lesson.durationMinutes}m
                                            </span>
                                          ) : null}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                ))}
                              </div>
                            </AccordionContent>
                          </AccordionItem>
                        ))}
                      </Accordion>
                    </div>
                  </AccordionContent>
                </AccordionItem>
              );
            })}
          </Accordion>
        </CardContent>
      </Card>

      {logs.length > 0 ? (
        <Card>
          <div className="px-5 pt-4 pb-1">
            <p className="text-sm font-medium">Activity Log</p>
          </div>
          <CardContent className="px-5 pb-4">
            <ScrollArea className="h-60">
              <div className="space-y-1 pr-3">
                {logs.map((log) => (
                  <div
                    key={`${log.unit}-${log.week}-${log.lesson}-${log.timestamp}`}
                    className="flex items-start gap-2 py-1 text-xs"
                  >
                    <StatusIcon status={log.status} />
                    <div className="min-w-0 flex-1">
                      <span className="font-medium text-foreground">
                        U{log.unit} W{log.week} L{log.lesson}:
                      </span>{" "}
                      <span className="text-muted-foreground">
                        {log.title}
                      </span>
                      {log.durationMs ? (
                        <span className="text-muted-foreground">
                          {" "}
                          · {Math.round(log.durationMs / 1000)}s
                        </span>
                      ) : null}
                    </div>
                  </div>
                ))}
                <div ref={logsEndRef} />
              </div>
            </ScrollArea>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
