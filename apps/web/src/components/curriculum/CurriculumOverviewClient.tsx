"use client";

import type { ReactNode } from "react";
import { Flex, View } from "@instructure/ui";

import type {
  ClassCurriculumOverview,
  CurriculumOverviewContext,
  TemplateCurriculumOverview,
} from "@/lib/curriculum/types";

import { CurriculumInstUIProvider } from "./CurriculumInstUIProvider";
import {
  ClassRail,
  CourseHomeHero,
  ModuleProgressList,
  toCourseHomeViewModel,
} from "./course-home";

type OverviewData = ClassCurriculumOverview | TemplateCurriculumOverview;

interface CurriculumOverviewClientProps {
  overview: OverviewData;
  context: CurriculumOverviewContext;
  /**
   * Optional content rendered as its own full-width band below the bento
   * rail. The class route passes its `ClassAnnouncementsSection` here so
   * the announcements share the same container as the rest of the page.
   */
  announcementsSlot?: ReactNode;
}

function sumLessons(overview: OverviewData): number {
  return overview.units.reduce((sum, u) => sum + u.lessonCount, 0);
}

function programName(overview: OverviewData): string {
  if ("curriculumName" in overview) return overview.curriculumName;
  return overview.templateName;
}

export function CurriculumOverviewClient({
  overview,
  context,
  announcementsSlot,
}: CurriculumOverviewClientProps) {
  const vm = toCourseHomeViewModel(overview, context);
  const isClass = context.kind === "class";
  const totalLessons = sumLessons(overview);

  return (
    // Wrap in CurriculumInstUIProvider so the Canvas theme is applied
    // for teacher / org-admin roles too — their dashboard layout
    // (DashboardLayoutClient) does NOT provide one upstream.
    <CurriculumInstUIProvider>
    <View as="div" padding="medium" maxWidth="100%">
      <Flex direction="column" gap="medium">
        <Flex.Item>
          <CourseHomeHero
            context={vm.context}
            title={vm.title}
            subtitle={vm.subtitle}
            programName={programName(overview)}
            units={vm.units}
            totalCount={vm.totalCount}
            completedCount={vm.completedCount}
            progressPct={vm.progressPct}
            nextAction={vm.nextAction}
            totalLessons={totalLessons}
          />
        </Flex.Item>

        <Flex.Item>
          <ModuleProgressList units={vm.units} context={vm.context} />
        </Flex.Item>

        {isClass ? (
          <Flex.Item>
            <ClassRail context={vm.context} units={vm.units} />
          </Flex.Item>
        ) : null}

        {announcementsSlot ? (
          <Flex.Item>
            <View as="div" display="block">
              {announcementsSlot}
            </View>
          </Flex.Item>
        ) : null}
      </Flex>
    </View>
    </CurriculumInstUIProvider>
  );
}
