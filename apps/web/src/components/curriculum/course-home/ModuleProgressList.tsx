"use client";

import { BookOpen } from "lucide-react";
import { Flex, Text, View } from "@instructure/ui";

import type {
  CurriculumOverviewContext,
  CurriculumOverviewUnit,
} from "@/lib/curriculum/types";

import { CurriculumEmptyState } from "./CurriculumEmptyState";
import { ModuleProgressRow } from "./ModuleProgressRow";

interface ModuleProgressListProps {
  units: CurriculumOverviewUnit[];
  context: CurriculumOverviewContext;
}

function totalLessons(units: CurriculumOverviewUnit[]): number {
  return units.reduce((sum, u) => sum + u.lessonCount, 0);
}

function findCurrentIndex(units: CurriculumOverviewUnit[]): number {
  // Prefer the first unit that has overdue work, otherwise the first unlocked.
  const overdue = units.findIndex(
    (u) => u.lockState === "unlocked" && u.hasOverdueIncomplete === true,
  );
  if (overdue >= 0) return overdue;
  return units.findIndex((u) => u.lockState === "unlocked");
}

export function ModuleProgressList({
  units,
  context,
}: ModuleProgressListProps) {
  if (units.length === 0) {
    return (
      <CurriculumEmptyState
        icon={<BookOpen aria-hidden className="h-8 w-8" />}
        title="No modules yet"
        description="This curriculum has no units configured."
      />
    );
  }

  const lessons = totalLessons(units);
  const currentIndex = findCurrentIndex(units);

  return (
    <View as="section" display="block" aria-label="Modules">
      <Flex
        direction="row"
        alignItems="end"
        justifyItems="space-between"
        margin="0 0 small 0"
      >
        {/* Visually an x-small uppercase eyebrow, semantically an h2.
            Use Heading's own typography overrides to keep one source of
            truth on the rendered text (don't nest Text inside Heading —
            the cascade conflicts and announces "h2 Modules" while the
            visual reads as a caption). */}
        <h2 className="m-0 text-[11px] font-bold uppercase tracking-[0.06em] text-neutral-500">
          Modules
        </h2>
        <Text size="x-small" color="secondary">
          {units.length} module{units.length === 1 ? "" : "s"} · {lessons} lesson
          {lessons === 1 ? "" : "s"}
        </Text>
      </Flex>
      {/* Inner horizontal padding keeps the current-week 2px outer ring on
          ModuleProgressRow from clipping against the parent column edge. */}
      <View as="div" role="list" display="block" padding="xx-small x-small">
        {units.map((unit, i) => (
          <View
            key={unit.id}
            as="div"
            role="listitem"
            display="block"
            margin="0 0 x-small 0"
          >
            <ModuleProgressRow
              unit={unit}
              context={context}
              index={i}
              isLast={i === units.length - 1}
              defaultOpen={i === currentIndex}
            />
          </View>
        ))}
      </View>
    </View>
  );
}
