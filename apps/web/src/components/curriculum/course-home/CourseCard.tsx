"use client";

import {
  AlertTriangle,
  BookOpen,
  ChevronRight,
  Clock,
  Eye,
  Settings,
} from "lucide-react";
import {
  Button,
  Flex,
  Heading,
  Pill,
  ProgressBar,
  Text,
  View,
} from "@instructure/ui";

import type { MyClassSummary } from "@/lib/curriculum/types";

interface CourseCardProps {
  cls: MyClassSummary;
  isStudent: boolean;
  canManage: boolean;
}

// Deterministic locale + timezone so SSR + first client paint match —
// avoids React hydration warnings on the class card deadline pill.
const DEADLINE_FORMATTER = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function formatDeadline(value: string): string {
  return DEADLINE_FORMATTER.format(new Date(value));
}

export function CourseCard({ cls, isStudent, canManage }: CourseCardProps) {
  const href = `/curriculum/classes/${cls.classId}`;
  const manageHref = `/curriculum/manage/classes/${cls.classId}`;

  const hasProgress = cls.progressPercent !== null;
  const progressPercent = hasProgress ? (cls.progressPercent as number) : 0;
  const isComplete = progressPercent === 100;
  const showOverdue = isStudent && cls.hasOverdueIncomplete === true;

  // Teacher name with Org Admin fallback — students never see internal
  // account names.
  const teacherLabel =
    cls.teacherName && !/^org admin$/i.test(cls.teacherName)
      ? cls.teacherName
      : "Your instructor";

  return (
    // Outer card uses flex-column + height:100% so all cards in the
    // CourseCardGrid stretch to equal height and the footer action row
    // is pushed to the bottom via mt-auto, regardless of body length
    // (overdue chip / next-deadline line / no curriculum / etc.).
    <article
      aria-label={cls.className}
      className="flex h-full flex-col overflow-hidden rounded-md border border-neutral-200 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
    >
      {/* Body */}
      <View as="div" padding="medium">
        <Flex direction="row" alignItems="start" justifyItems="space-between" margin="0 0 small 0">
          <Flex.Item>
            <View
              as="span"
              display="inline-block"
              background="secondary"
              borderRadius="small"
              padding="xx-small"
            >
              <BookOpen aria-hidden className="h-4 w-4 text-blue-700" />
            </View>
          </Flex.Item>
          {hasProgress ? (
            <Flex.Item>
              <Pill color={isComplete ? "success" : "info"}>
                {isComplete ? "Complete" : `${progressPercent}%`}
              </Pill>
            </Flex.Item>
          ) : null}
        </Flex>

        <Heading level="h3" as="h3" margin="0">
          {cls.className}
        </Heading>

        <Text size="small" color="secondary" as="p">
          Teacher: <Text weight="bold">{teacherLabel}</Text>
        </Text>

        {cls.curriculumTitle ? (
          <Text size="small" color="secondary" as="p">
            Curriculum: <Text weight="bold">{cls.curriculumTitle}</Text>
          </Text>
        ) : null}

        {showOverdue ? (
          <View as="div" margin="x-small 0 0 0">
            <Pill color="danger" renderIcon={<AlertTriangle size={10} aria-hidden />}>
              Overdue
            </Pill>
          </View>
        ) : null}

        {isStudent && cls.earliestIncompleteDueDate ? (
          <Text size="small" color="secondary" as="p">
            Next deadline:{" "}
            <Text weight="bold">{formatDeadline(cls.earliestIncompleteDueDate)}</Text>
          </Text>
        ) : null}
      </View>

      {/* Progress bar */}
      {hasProgress ? (
        <View as="div" padding="0 medium small medium">
          <Flex direction="row" alignItems="center" justifyItems="space-between" margin="0 0 xx-small 0">
            <Text size="x-small" color="secondary">
              Progress
            </Text>
            <Text size="x-small" color="secondary">
              {cls.completedLessons ?? 0} / {cls.totalLessons} lessons
            </Text>
          </Flex>
          <ProgressBar
            screenReaderLabel={`${progressPercent}% of ${cls.className} complete`}
            valueNow={progressPercent}
            valueMax={100}
            size="x-small"
            meterColor={isComplete ? "success" : "brand"}
          />
        </View>
      ) : null}

      {/* Lesson count (non-students without progress) */}
      {!hasProgress && cls.totalLessons > 0 ? (
        <View as="div" padding="0 medium small medium">
          <Flex direction="row" alignItems="center" gap="xx-small">
            <Clock aria-hidden className="h-3 w-3 text-neutral-500" />
            <Text size="x-small" color="secondary">
              {cls.totalLessons} lesson{cls.totalLessons !== 1 ? "s" : ""}
            </Text>
          </Flex>
        </View>
      ) : null}

      {/* Footer actions — pushed to bottom of card via mt-auto so all
          cards in the CourseCardGrid align footers. Buttons use Canvas
          Button's `href` (renders as <a>) instead of wrapping a Button
          in a <Link>, which would nest interactive elements (invalid
          HTML, double click events, a11y role conflict). */}
      <View
        as="div"
        background="secondary"
        borderWidth="small 0 0 0"
        borderColor="secondary"
        padding="x-small medium"
        className="mt-auto"
      >
        <Flex direction="row" gap="x-small">
          {isStudent ? (
            <Flex.Item shouldGrow>
              <Button color="primary" display="block" href={href}>
                Continue
                <ChevronRight aria-hidden className="ml-1 h-3.5 w-3.5" />
              </Button>
            </Flex.Item>
          ) : (
            <>
              <Flex.Item shouldGrow>
                <Button color="secondary" display="block" href={href}>
                  <Eye aria-hidden className="mr-1 h-3.5 w-3.5" />
                  View
                </Button>
              </Flex.Item>
              {canManage ? (
                <Flex.Item shouldGrow>
                  <Button color="primary" display="block" href={manageHref}>
                    <Settings aria-hidden className="mr-1 h-3.5 w-3.5" />
                    Manage
                  </Button>
                </Flex.Item>
              ) : null}
            </>
          )}
        </Flex>
      </View>
    </article>
  );
}
