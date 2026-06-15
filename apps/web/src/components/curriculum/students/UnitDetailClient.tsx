"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  Clock,
  FileDown,
  Loader2,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import {
  Breadcrumb,
  BreadcrumbLink,
  Button,
  Flex,
  Heading,
  Pill,
  ProgressBar,
  Text,
  View,
} from "@instructure/ui";

import { CurriculumInstUIProvider } from "@/components/curriculum/CurriculumInstUIProvider";
import type {
  CurriculumUnitDetail,
  CurriculumWeekSummary,
} from "@/lib/curriculum/types";

interface UnitDetailClientProps {
  unit: CurriculumUnitDetail;
  classId: string;
  canExportLessonPlans?: boolean;
}

type WeekStatus = "not_started" | "in_progress" | "complete";

function getWeekStatus(week: CurriculumWeekSummary): WeekStatus {
  if (week.lessonCount === 0) return "not_started";
  if (week.lessonsCompleted === 0) return "not_started";
  if (week.lessonsCompleted >= week.lessonCount) return "complete";
  return "in_progress";
}

// Deterministic date formatter so SSR + first client paint match —
// avoids React hydration warnings on due dates.
const shortDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function WeekStatusChip({ status }: { status: WeekStatus }) {
  switch (status) {
    case "complete":
      return (
        <Pill color="success" renderIcon={<CheckCircle2 size={12} aria-hidden />}>
          Complete
        </Pill>
      );
    case "in_progress":
      return <Pill color="info">In progress</Pill>;
    default:
      return <Pill>Not started</Pill>;
  }
}

interface WeekCardProps {
  week: CurriculumWeekSummary;
  classId: string;
}

function WeekCard({ week, classId }: WeekCardProps) {
  const router = useRouter();
  const isLocked = week.isLocked === true;
  const weekStatus = getWeekStatus(week);
  const progressPct =
    week.lessonCount > 0
      ? Math.round((week.lessonsCompleted / week.lessonCount) * 100)
      : 0;
  const weekUrl = `/curriculum/classes/${classId}/weeks/${week.id}`;

  // Defer locale-sensitive "unlocksAt" formatting until after hydration
  // so SSR and first client paint don't disagree on timezone/locale.
  const [unlocksAtRelative, setUnlocksAtRelative] = useState<string | null>(
    null,
  );
  useEffect(() => {
    if (!week.unlocksAt) {
      setUnlocksAtRelative(null);
      return;
    }
    setUnlocksAtRelative(
      new Date(week.unlocksAt).toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }),
    );
  }, [week.unlocksAt]);

  const dueDateLabel = week.dueDate
    ? shortDateFormatter.format(new Date(week.dueDate))
    : null;

  return (
    <View
      as="section"
      background="primary"
      borderWidth="small"
      borderColor="secondary"
      borderRadius="medium"
      shadow="resting"
      padding="medium"
      margin="0 0 small 0"
      {...(isLocked ? { style: { opacity: 0.75 } } : {})}
    >
      <Flex direction="row" alignItems="start" gap="medium" wrap="wrap">
        {/* Icon bubble */}
        <Flex.Item>
          <View
            as="span"
            display="inline-block"
            background={isLocked ? "secondary" : "primary"}
            borderRadius="medium"
            padding="x-small"
          >
            {isLocked ? (
              <Lock aria-hidden className="h-5 w-5 text-neutral-400" />
            ) : (
              <Calendar aria-hidden className="h-5 w-5 text-blue-700" />
            )}
          </View>
        </Flex.Item>

        {/* Title + meta */}
        <Flex.Item shouldGrow shouldShrink>
          <Text
            size="x-small"
            weight="bold"
            transform="uppercase"
            letterSpacing="expanded"
            color="brand"
          >
            Week {week.weekNumber}
          </Text>
          <Heading level="h2" as="h2" margin="xx-small 0 0 0">
            {week.title}
          </Heading>
          {week.description ? (
            <Text size="small" color="secondary" as="p">
              {week.description}
            </Text>
          ) : null}

          <View as="div" margin="x-small 0 0 0">
            <Flex direction="row" alignItems="center" gap="x-small" wrap="wrap">
              {isLocked ? (
                <Pill renderIcon={<Lock size={12} aria-hidden />}>Locked</Pill>
              ) : (
                <WeekStatusChip status={weekStatus} />
              )}
              {!isLocked && dueDateLabel ? (
                week.isOverdue ? (
                  <Pill color="danger" renderIcon={<Clock size={12} aria-hidden />}>
                    Overdue
                  </Pill>
                ) : (
                  <Pill renderIcon={<Clock size={12} aria-hidden />}>
                    Due {dueDateLabel}
                  </Pill>
                )
              ) : null}
            </Flex>
          </View>

          {isLocked ? (
            <Text size="x-small" color="secondary" as="p">
              {week.unlocksAt
                ? unlocksAtRelative
                  ? `Unlocks ${unlocksAtRelative}`
                  : "Locked"
                : "Locked — start date not yet configured. Contact your instructor."}
            </Text>
          ) : null}
        </Flex.Item>

        {/* Right rail: progress + actions */}
        {!isLocked ? (
          <Flex.Item size="16rem">
            <View as="div" display="block">
              <Flex
                direction="row"
                alignItems="center"
                justifyItems="space-between"
                margin="0 0 xx-small 0"
              >
                <Text size="x-small" color="secondary">
                  {week.lessonsCompleted} / {week.lessonCount} lessons
                </Text>
                <Text size="x-small" weight="bold">
                  {progressPct}%
                </Text>
              </Flex>
              <ProgressBar
                screenReaderLabel={`${progressPct}% of week ${week.weekNumber} complete`}
                valueNow={progressPct}
                valueMax={100}
                size="x-small"
                meterColor={progressPct === 100 ? "success" : "brand"}
              />

              <View as="div" margin="x-small 0 0 0">
                <Flex direction="row" gap="x-small">
                  <Flex.Item shouldGrow>
                    <Button
                      color="secondary"
                      display="block"
                      onClick={() => router.push(weekUrl)}
                      renderIcon={<BookOpen size={14} aria-hidden />}
                    >
                      Lessons
                    </Button>
                  </Flex.Item>
                  <Flex.Item shouldGrow>
                    <Button
                      color="primary"
                      display="block"
                      onClick={() => router.push(weekUrl)}
                    >
                      Continue
                      <ArrowRight aria-hidden className="ml-1 h-4 w-4" />
                    </Button>
                  </Flex.Item>
                </Flex>
              </View>
            </View>
          </Flex.Item>
        ) : null}
      </Flex>
    </View>
  );
}

export function UnitDetailClient({
  unit,
  classId,
  canExportLessonPlans = false,
}: UnitDetailClientProps) {
  const router = useRouter();
  const [exportingPdf, setExportingPdf] = useState(false);

  async function exportUnitLessonPlansPdf() {
    setExportingPdf(true);
    try {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/units/${unit.id}/export?format=pdf`,
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(
          typeof data.error === "string" ? data.error : "PDF export failed",
        );
      }
      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition");
      const match = cd?.match(/filename="([^"]+)"/);
      const filename = match?.[1] ?? "unit-lesson-plans.pdf";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Unit lesson plans PDF downloaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "PDF export failed");
    } finally {
      setExportingPdf(false);
    }
  }

  const totalLessons = unit.weeks.reduce((sum, w) => sum + w.lessonCount, 0);
  const completedLessons = unit.weeks.reduce(
    (sum, w) => sum + w.lessonsCompleted,
    0,
  );
  const unitProgressPct =
    totalLessons > 0 ? Math.round((completedLessons / totalLessons) * 100) : 0;

  return (
    // Wrap in CurriculumInstUIProvider so the Canvas theme is applied
    // for teacher / org-admin roles too — their dashboard layout
    // doesn't provide one upstream.
    <CurriculumInstUIProvider>
    {/* Match the wide assessment-page width so unit detail doesn't stretch
        edge-to-edge on large viewports while the rest of the assessment
        surfaces stay constrained. max-w-screen-2xl == AssessmentPage's
        `wide` token. */}
    <div className="mx-auto w-full max-w-screen-2xl px-4 py-6 md:px-8 lg:px-10">
      {/* Top breadcrumb + action */}
      <Flex
        direction="row"
        alignItems="center"
        justifyItems="space-between"
        wrap="wrap"
        gap="small"
        margin="0 0 medium 0"
      >
        <Flex.Item shouldGrow shouldShrink>
          <Breadcrumb label="Unit navigation" size="small">
            <BreadcrumbLink
              onClick={() => router.push("/curriculum/browse")}
            >
              Curriculum
            </BreadcrumbLink>
            <BreadcrumbLink
              onClick={() => router.push(`/curriculum/classes/${classId}`)}
            >
              Class home
            </BreadcrumbLink>
            <BreadcrumbLink>{unit.name}</BreadcrumbLink>
          </Breadcrumb>
        </Flex.Item>
        <Flex.Item>
          <Button
            color="secondary"
            onClick={() => router.push(`/curriculum/classes/${classId}`)}
          >
            Class Home
          </Button>
        </Flex.Item>
      </Flex>

      {/* Unit hero */}
      <View
        as="section"
        background="primary"
        borderWidth="small"
        borderColor="secondary"
        borderRadius="medium"
        shadow="resting"
        margin="0 0 medium 0"
      >
        <View
          as="div"
          background="secondary"
          borderWidth="0 0 small 0"
          borderColor="secondary"
          padding="medium"
        >
          <Flex direction="row" alignItems="center" gap="medium" wrap="wrap">
            <Flex.Item>
              <View
                as="div"
                background="primary"
                borderRadius="medium"
                padding="x-small medium"
              >
                <Text size="large" weight="bold" color="brand">
                  {unit.order}
                </Text>
              </View>
            </Flex.Item>
            <Flex.Item shouldGrow shouldShrink>
              <Text
                size="x-small"
                weight="bold"
                transform="uppercase"
                letterSpacing="expanded"
                color="brand"
              >
                Unit
              </Text>
              <Heading level="h1" as="h1" margin="xx-small 0 0 0">
                {unit.name}
              </Heading>
              {unit.description ? (
                <Text size="small" color="secondary" as="p">
                  {unit.description}
                </Text>
              ) : null}
            </Flex.Item>
            {canExportLessonPlans ? (
              <Flex.Item>
                <Button
                  color="secondary"
                  interaction={
                    exportingPdf || unit.weeks.length === 0
                      ? "disabled"
                      : "enabled"
                  }
                  onClick={() => void exportUnitLessonPlansPdf()}
                  renderIcon={
                    exportingPdf ? (
                      <Loader2 size={14} aria-hidden className="animate-spin" />
                    ) : (
                      <FileDown size={14} aria-hidden />
                    )
                  }
                >
                  Export lesson plans (PDF)
                </Button>
              </Flex.Item>
            ) : null}
          </Flex>
        </View>

        {/* Unit progress strip */}
        {unit.weeks.length > 0 ? (
          <View as="div" padding="medium">
            <Flex
              direction="row"
              alignItems="center"
              justifyItems="space-between"
              margin="0 0 xx-small 0"
              wrap="wrap"
            >
              <Text size="small" color="secondary">
                <Text weight="bold">{completedLessons}</Text> of{" "}
                <Text weight="bold">{totalLessons}</Text> lessons complete
              </Text>
              <Text size="small" weight="bold">
                {unitProgressPct}%
              </Text>
            </Flex>
            <ProgressBar
              screenReaderLabel={`${unitProgressPct}% of unit ${unit.name} complete`}
              valueNow={unitProgressPct}
              valueMax={100}
              size="small"
              meterColor={unitProgressPct === 100 ? "success" : "brand"}
            />
            <Text size="x-small" color="secondary" as="p">
              {unit.weeks.length} {unit.weeks.length === 1 ? "week" : "weeks"}{" "}
              · {totalLessons} {totalLessons === 1 ? "lesson" : "lessons"}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Weeks list */}
      {unit.weeks.length === 0 ? (
        <View
          as="div"
          background="primary"
          borderWidth="small"
          borderColor="secondary"
          borderRadius="medium"
          padding="large"
          textAlign="center"
        >
          <Calendar
            aria-hidden
            className="mx-auto mb-3 h-8 w-8 text-neutral-500"
          />
          <Text size="small" color="secondary">
            No weeks have been added to this unit yet.
          </Text>
        </View>
      ) : (
        <View as="div" display="block">
          {unit.weeks.map((week) => (
            <WeekCard key={week.id} week={week} classId={classId} />
          ))}
        </View>
      )}
    </div>
    </CurriculumInstUIProvider>
  );
}
