"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import {
  BookOpen,
  CheckCircle,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Clock,
  FileCheck2,
  Lock,
  Pencil,
  Wrench,
} from "lucide-react";
import {
  View,
  Flex,
  Heading,
  Text,
  Button,
  IconButton,
  Pill,
  ProgressBar,
  Breadcrumb,
  BreadcrumbLink,
  ScreenReaderContent,
} from "@instructure/ui";

const CurriculumViewer = dynamic(
  () => import("@/components/curriculum/editor/CurriculumViewer"),
  {
    loading: () => (
      <View as="div" display="block" background="secondary" borderRadius="medium" height="8rem" />
    ),
  },
);

// ─── Types ──────────────────────────────────────────────────────

export interface WeekLesson {
  id: string;
  title: string;
  objective: string | null;
  order: number;
  instructionContent: unknown[] | null;
  durationMinutes: number;
  vocabulary: string[];
  teksCode: string | null;
  toolType: string | null;
  isCompleted: boolean;
  isUnlocked: boolean;
}

export interface WeekQuizCard {
  id: string;
  title: string;
  questionCount: number;
  bestScore: number | null;
  attemptCount: number;
  unlocked: boolean;
}

export interface WeekTestCard {
  id: string;
  title: string;
  questionCount: number;
  passingScore: number;
  maxAttempts: number;
  attemptsTaken: number;
  bestScore: number | null;
  passed: boolean | null;
  unlocked: boolean;
}

interface WeekDetailClientProps {
  classId: string;
  weekNumber: number;
  weekTitle: string;
  weekDescription: string | null;
  unitName: string;
  lessons: WeekLesson[];
  canEdit: boolean;
  dueDate: string | null;
  isOverdue: boolean;
  weekProgressPercent: number;
  quizCard: WeekQuizCard | null;
  testCard: WeekTestCard | null;
}

// Canvas color tokens
const CANVAS_PRIMARY = "#0056D2";
const CANVAS_AMBER = "#C23C0D";

// ─── Main Component ──────────────────────────────────────────────

export function WeekDetailClient({
  classId,
  weekNumber,
  weekTitle,
  weekDescription,
  unitName,
  lessons,
  canEdit,
  dueDate,
  isOverdue,
  weekProgressPercent,
  quizCard,
  testCard,
}: WeekDetailClientProps) {
  const router = useRouter();

  const dueLabel =
    dueDate &&
    new Date(dueDate).toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    });

  return (
    <View as="div" display="block" background="secondary" minHeight="100vh">
      <View
        as="div"
        display="block"
        maxWidth="56rem"
        margin="0 auto"
        padding="large medium"
      >
        {/* Breadcrumb */}
        <Breadcrumb label="Week navigation" size="small" margin="0 0 large 0">
          <BreadcrumbLink onClick={() => router.push("/curriculum")}>
            Curriculum
          </BreadcrumbLink>
          <BreadcrumbLink onClick={() => router.push(`/curriculum/classes/${classId}`)}>
            Class
          </BreadcrumbLink>
          <BreadcrumbLink>
            {unitName} · Week {weekNumber}
          </BreadcrumbLink>
        </Breadcrumb>

        {/* Week Header */}
        <View
          as="div"
          display="block"
          borderRadius="large"
          borderWidth="small"
          borderColor="secondary"
          background="primary"
          shadow="resting"
          padding="large"
          margin="0 0 large 0"
        >
          <Flex alignItems="start" gap="medium" wrap="wrap">
            <span
              aria-hidden
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                width: 48,
                height: 48,
                borderRadius: 10,
                background: "#E8F3FC",
                color: CANVAS_PRIMARY,
                fontWeight: 700,
                fontSize: 18,
                flexShrink: 0,
              }}
            >
              {weekNumber}
            </span>

            <Flex direction="column" gap="x-small" style={{ flex: 1, minWidth: 0 }}>
              <Flex alignItems="start" gap="x-small" wrap="wrap">
                <Heading level="h1" as="h1" margin="0" style={{ flex: 1 }}>
                  {weekTitle}
                </Heading>
                {dueLabel && (
                  <Pill color={isOverdue ? "danger" : undefined}>
                    Due {dueLabel}
                    {isOverdue ? " · Overdue" : ""}
                  </Pill>
                )}
              </Flex>

              {weekDescription && (
                <Text size="small" color="secondary">
                  {weekDescription}
                </Text>
              )}

              <Text size="x-small" color="secondary">
                {lessons.length} {lessons.length === 1 ? "lesson" : "lessons"}
              </Text>

              {!canEdit && (
                <View margin="x-small 0 0 0">
                  <Flex alignItems="center" justifyItems="space-between" margin="0 0 xx-small 0">
                    <Text size="x-small" color="secondary">Week progress</Text>
                    <Text size="x-small" weight="bold">
                      {weekProgressPercent}%
                      <ScreenReaderContent> complete</ScreenReaderContent>
                    </Text>
                  </Flex>
                  <ProgressBar
                    screenReaderLabel={`Week ${weekNumber} progress: ${weekProgressPercent}%`}
                    valueNow={weekProgressPercent}
                    valueMax={100}
                    size="small"
                    meterColor={weekProgressPercent === 100 ? "success" : "brand"}
                  />
                </View>
              )}
            </Flex>
          </Flex>
        </View>

        {/* Quiz & Test cards */}
        {(quizCard ?? testCard) && (
          <View as="div" display="block" margin="0 0 large 0">
            <Flex gap="medium" wrap="wrap">
              {quizCard && (
                <View
                  as="div"
                  display="block"
                  borderRadius="large"
                  borderWidth="small"
                  borderColor="secondary"
                  background="primary"
                  shadow="resting"
                  padding="medium"
                  style={{ flex: "1 1 240px" }}
                >
                  <Flex alignItems="start" gap="small">
                    <span
                      aria-hidden
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        width: 40,
                        height: 40,
                        borderRadius: 8,
                        background: "#E8F3FC",
                        flexShrink: 0,
                      }}
                    >
                      <ClipboardList size={20} style={{ color: CANVAS_PRIMARY }} aria-hidden />
                    </span>

                    <Flex direction="column" gap="x-small" style={{ flex: 1, minWidth: 0 }}>
                      <Heading level="h2" as="h2" margin="0">
                        Week quiz
                      </Heading>
                      <Text size="small" color="secondary">
                        {quizCard.title}
                      </Text>
                      <Text size="x-small" color="secondary">
                        {quizCard.questionCount}{" "}
                        {quizCard.questionCount === 1 ? "question" : "questions"}
                      </Text>

                      {!canEdit && (
                        <>
                          <Text size="x-small" color="secondary">
                            Best score:{" "}
                            <Text as="span" size="x-small" weight="bold">
                              {quizCard.bestScore != null
                                ? `${Math.round(quizCard.bestScore)}%`
                                : "—"}
                            </Text>
                            {" · "}Attempts: {quizCard.attemptCount}
                          </Text>
                          {quizCard.unlocked ? (
                            <Button
                              color="primary"
                              size="small"
                              margin="x-small 0 0 0"
                              onClick={() =>
                                router.push(
                                  `/curriculum/classes/${classId}/quizzes/${quizCard.id}`,
                                )
                              }
                            >
                              {quizCard.attemptCount > 0 ? "Retake quiz" : "Take quiz"}
                            </Button>
                          ) : (
                            <Flex alignItems="center" gap="xx-small" margin="x-small 0 0 0">
                              <Lock size={12} aria-hidden style={{ color: CANVAS_AMBER }} />
                              <Text size="x-small" style={{ color: CANVAS_AMBER }}>
                                Complete all lessons to unlock.
                              </Text>
                            </Flex>
                          )}
                        </>
                      )}

                      {canEdit && (
                        <Button
                          color="secondary"
                          size="small"
                          margin="x-small 0 0 0"
                          onClick={() =>
                            router.push(
                              `/curriculum/classes/${classId}/quizzes/${quizCard.id}`,
                            )
                          }
                        >
                          Preview quiz
                        </Button>
                      )}
                    </Flex>
                  </Flex>
                </View>
              )}

              {testCard && (
                <View
                  as="div"
                  display="block"
                  borderRadius="large"
                  borderWidth="small"
                  borderColor="secondary"
                  background="primary"
                  shadow="resting"
                  padding="medium"
                  style={{ flex: "1 1 240px" }}
                >
                  <Flex alignItems="start" gap="small">
                    <span
                      aria-hidden
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        width: 40,
                        height: 40,
                        borderRadius: 8,
                        background: "#E8F3FC",
                        flexShrink: 0,
                      }}
                    >
                      <FileCheck2 size={20} style={{ color: CANVAS_PRIMARY }} aria-hidden />
                    </span>

                    <Flex direction="column" gap="x-small" style={{ flex: 1, minWidth: 0 }}>
                      <Heading level="h2" as="h2" margin="0">
                        End-of-unit test
                      </Heading>
                      <Text size="small" color="secondary">
                        {testCard.title}
                      </Text>
                      <Text size="x-small" color="secondary">
                        Pass {testCard.passingScore}% · {testCard.questionCount} questions ·
                        Max {testCard.maxAttempts} attempts
                      </Text>

                      {!canEdit && (
                        <>
                          <Text size="x-small" color="secondary">
                            Best score:{" "}
                            <Text as="span" size="x-small" weight="bold">
                              {testCard.bestScore != null
                                ? `${Math.round(testCard.bestScore)}%`
                                : "—"}
                            </Text>
                            {testCard.passed != null && (
                              <>
                                {" · "}
                                <Text
                                  as="span"
                                  size="x-small"
                                  color={testCard.passed ? "success" : "danger"}
                                >
                                  {testCard.passed ? "Passed" : "Not passed yet"}
                                </Text>
                              </>
                            )}
                          </Text>
                          <Text size="x-small" color="secondary">
                            Attempts remaining:{" "}
                            {Math.max(0, testCard.maxAttempts - testCard.attemptsTaken)}
                          </Text>
                          {testCard.unlocked &&
                          testCard.attemptsTaken < testCard.maxAttempts ? (
                            <Button
                              color="primary"
                              size="small"
                              margin="x-small 0 0 0"
                              onClick={() =>
                                router.push(
                                  `/curriculum/classes/${classId}/tests/${testCard.id}`,
                                )
                              }
                            >
                              {testCard.attemptsTaken > 0 ? "Retake test" : "Take test"}
                            </Button>
                          ) : testCard.unlocked ? (
                            <View margin="x-small 0 0 0">
                              <Text size="x-small" color="secondary">
                                No attempts remaining. Contact your instructor if you need
                                another try.
                              </Text>
                            </View>
                          ) : (
                            <Flex alignItems="center" gap="xx-small" margin="x-small 0 0 0">
                              <Lock size={12} aria-hidden style={{ color: CANVAS_AMBER }} />
                              <Text size="x-small" style={{ color: CANVAS_AMBER }}>
                                Complete lessons and the week quiz (if any) to unlock.
                              </Text>
                            </Flex>
                          )}
                        </>
                      )}

                      {canEdit && (
                        <Button
                          color="secondary"
                          size="small"
                          margin="x-small 0 0 0"
                          onClick={() =>
                            router.push(
                              `/curriculum/classes/${classId}/tests/${testCard.id}`,
                            )
                          }
                        >
                          Preview test
                        </Button>
                      )}
                    </Flex>
                  </Flex>
                </View>
              )}
            </Flex>
          </View>
        )}

        {/* Lessons */}
        {lessons.length === 0 ? (
          <View
            as="div"
            display="block"
            borderRadius="large"
            borderWidth="small"
            borderColor="secondary"
            background="primary"
            shadow="resting"
            padding="xx-large"
            textAlign="center"
          >
            <BookOpen
              size={32}
              aria-hidden
              style={{ color: "#C7CDD1", marginBottom: 12 }}
            />
            <Text size="small" color="secondary">
              No lessons in this week yet.
            </Text>
          </View>
        ) : (
          <Flex direction="column" gap="small">
            {lessons.map((lesson) => (
              <LessonCard
                key={lesson.id}
                lesson={lesson}
                classId={classId}
                canEdit={canEdit}
              />
            ))}
          </Flex>
        )}
      </View>
    </View>
  );
}

// ─── Lesson Card ────────────────────────────────────────────────

function LessonCard({
  lesson,
  classId,
  canEdit,
}: {
  lesson: WeekLesson;
  classId: string;
  canEdit: boolean;
}) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);
  const isLocked = !canEdit && !lesson.isUnlocked;
  const hasContent =
    Array.isArray(lesson.instructionContent) &&
    lesson.instructionContent.length > 0;

  return (
    <View
      as="article"
      display="block"
      borderRadius="large"
      borderWidth="small"
      borderColor="secondary"
      background="primary"
      shadow="resting"
      overflowX="hidden"
      style={{ opacity: isLocked ? 0.6 : 1 }}
    >
      {/*
        Header row redesign — the entire card used to be a single big <button>
        which made the right-hand "Open" CTA impossible to tap without also
        toggling the preview. Split into three regions:
          (1) chevron toggle on the left — small click target, controls preview
          (2) clickable title region — also toggles preview
          (3) "Open" InstUI button on the right — sends the student to the
              dedicated lesson page where the real work happens
        This matches the pattern asked for: "toggle for a small preview, then
        the button on the right of the card calls Open."
      */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "16px 20px",
        }}
      >
        {/* Order / status bubble */}
        <span
          aria-hidden
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: 36,
            height: 36,
            borderRadius: "50%",
            background: lesson.isCompleted
              ? "#E6F4EE"
              : isLocked
                ? "#F5F5F5"
                : "#E8F3FC",
            color: lesson.isCompleted
              ? "#0B7B3E"
              : isLocked
                ? "#8B969E"
                : CANVAS_PRIMARY,
            fontWeight: 600,
            fontSize: 14,
            flexShrink: 0,
          }}
        >
          {lesson.isCompleted ? (
            <CheckCircle size={18} aria-hidden />
          ) : isLocked ? (
            <Lock size={14} aria-hidden />
          ) : (
            lesson.order
          )}
        </span>

        {/* Title + meta — clicking toggles the preview (mirrors the chevron). */}
        <button
          type="button"
          onClick={() => !isLocked && setExpanded((prev) => !prev)}
          disabled={isLocked}
          aria-expanded={expanded}
          aria-controls={`lesson-preview-${lesson.id}`}
          style={{
            flex: 1,
            minWidth: 0,
            display: "block",
            background: "none",
            border: "none",
            padding: 0,
            textAlign: "left",
            cursor: isLocked ? "not-allowed" : "pointer",
            font: "inherit",
            color: "inherit",
          }}
        >
          <Heading level="h3" as="h3" margin="0 0 xx-small 0">
            {lesson.title}
          </Heading>
          {lesson.objective && (
            <Text size="small" color="secondary">
              {lesson.objective}
            </Text>
          )}
          <Flex alignItems="center" gap="small" wrap="wrap" margin="x-small 0 0 0">
            <Flex alignItems="center" gap="xx-small">
              <Clock size={12} aria-hidden style={{ color: "#6B7280" }} />
              <Text size="x-small" color="secondary">
                {lesson.durationMinutes} min
              </Text>
            </Flex>
            {/* TEKS compliance code hidden in student-facing lesson list. */}
            {lesson.toolType && lesson.toolType !== "NONE" && (
              <Flex alignItems="center" gap="xx-small">
                <Wrench size={12} aria-hidden style={{ color: "#6B7280" }} />
                <Text size="x-small" color="secondary">
                  {formatToolType(lesson.toolType)}
                </Text>
              </Flex>
            )}
            {lesson.vocabulary.length > 0 && (
              <Text size="x-small" color="secondary">
                {lesson.vocabulary.length} vocab terms
              </Text>
            )}
          </Flex>
        </button>

        {/* Right side: preview toggle chevron + Open CTA. */}
        <Flex alignItems="center" gap="small" style={{ flexShrink: 0 }}>
          {lesson.isCompleted && (
            <Pill color="success">Done</Pill>
          )}
          {!isLocked && (
            <IconButton
              size="small"
              withBackground={false}
              withBorder={false}
              screenReaderLabel={expanded ? "Hide preview" : "Show preview"}
              onClick={() => setExpanded((prev) => !prev)}
            >
              {expanded ? (
                <ChevronDown size={16} aria-hidden />
              ) : (
                <ChevronRight size={16} aria-hidden />
              )}
            </IconButton>
          )}
          <Button
            color="primary"
            size="small"
            interaction={isLocked ? "disabled" : "enabled"}
            onClick={() =>
              router.push(`/curriculum/classes/${classId}/lessons/${lesson.id}`)
            }
            renderIcon={<BookOpen size={14} aria-hidden />}
          >
            Open
          </Button>
        </Flex>
      </div>

      {/* Expanded preview — read-only snippet. The header "Open" CTA is the
          canonical way to launch the lesson; teachers see an additional
          "Edit" button here. */}
      {expanded && !isLocked && (
        <View
          as="div"
          display="block"
          borderWidth="small 0 0 0"
          borderColor="secondary"
          id={`lesson-preview-${lesson.id}`}
        >
          {canEdit && (
            <View as="div" display="block" background="secondary" padding="x-small medium">
              <Flex alignItems="center" gap="x-small" justifyItems="end">
                <Button
                  color="secondary"
                  size="small"
                  renderIcon={<Pencil size={14} aria-hidden />}
                  onClick={() =>
                    router.push(
                      `/curriculum/manage/classes/${classId}/lessons/${lesson.id}/edit`,
                    )
                  }
                >
                  Edit Lesson
                </Button>
              </Flex>
            </View>
          )}

          {/* Lesson content preview */}
          {hasContent && (
            <View as="div" display="block" padding="medium">
              <View
                as="div"
                display="block"
                borderRadius="medium"
                borderWidth="small"
                borderColor="secondary"
                background="secondary"
                padding="medium"
                maxHeight="25rem"
                overflowY="auto"
              >
                <CurriculumViewer content={lesson.instructionContent!} />
              </View>
            </View>
          )}

          {/* Vocabulary */}
          {lesson.vocabulary.length > 0 && (
            <View
              as="div"
              display="block"
              borderWidth="small 0 0 0"
              borderColor="secondary"
              padding="medium"
            >
              <Text
                size="x-small"
                weight="bold"
                style={{ textTransform: "uppercase", letterSpacing: "0.05em" }}
              >
                Vocabulary
              </Text>
              <Flex gap="x-small" wrap="wrap" margin="x-small 0 0 0">
                {lesson.vocabulary.map((word, i) => (
                  <Pill key={`${word}-${i}`}>{word}</Pill>
                ))}
              </Flex>
            </View>
          )}
        </View>
      )}
    </View>
  );
}

// ─── Helpers ────────────────────────────────────────────────────

function formatToolType(toolType: string): string {
  const labels: Record<string, string> = {
    CV_ANALYSIS: "CV Analysis",
    CV_BUILDER: "CV Builder",
    SPEECH_COACH: "Speech Coach",
    AI_INTERVIEW: "AI Interview",
    WORK_SIMULATION: "Work Simulation",
    ALL: "All Tools",
  };
  return labels[toolType] ?? toolType;
}
