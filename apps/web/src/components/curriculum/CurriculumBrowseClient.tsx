"use client";

import { useRouter } from "next/navigation";
import { GraduationCap } from "lucide-react";
import { Button, Flex, Heading, Text, View } from "@instructure/ui";

import type {
  CurriculumTemplateSummary,
  MyClassSummary,
} from "@/lib/curriculum/types";

import { CurriculumInstUIProvider } from "./CurriculumInstUIProvider";
import { CourseCardGrid, CurriculumEmptyState } from "./course-home";

interface CurriculumBrowseClientProps {
  myClasses: MyClassSummary[];
  // Templates are wired through the server payload but unused in this UI;
  // PR2 of the curriculum redesign deliberately keeps the templates list at
  // the route level. Prefixed with _ to signal "received but not consumed".
  templates: CurriculumTemplateSummary[];
  role: string | null;
}

export function CurriculumBrowseClient({
  myClasses,
  templates: _templates,
  role,
}: CurriculumBrowseClientProps) {
  const router = useRouter();
  const isStudent = role === "STUDENT";
  const canManage = role === "TEACHER" || role === "ORG_ADMIN";

  const headerSubtitle = isStudent
    ? "Your enrolled classes and available learning paths"
    : "Manage classes and review curriculum templates";

  return (
    // The dashboard layout (DashboardLayoutClient) doesn't wrap teacher
    // / org-admin pages in InstUISettingsProvider, so we have to wrap
    // this component locally to apply the Canvas theme to View/Heading/
    // Button/etc. The student layout already provides one upstream.
    <CurriculumInstUIProvider>
    <View as="div" padding="medium" maxWidth="100%">
      {/* Canvas-styled hero card */}
      <View
        as="header"
        background="primary"
        borderWidth="small"
        borderColor="secondary"
        borderRadius="medium"
        shadow="resting"
        padding="medium"
        margin="0 0 medium 0"
        data-tour="curriculum-header"
      >
        <Flex
          direction="row"
          alignItems="end"
          justifyItems="space-between"
          wrap="wrap"
          gap="small"
        >
          <Flex.Item shouldGrow shouldShrink>
            <Text
              size="x-small"
              weight="bold"
              transform="uppercase"
              letterSpacing="expanded"
              color="brand"
            >
              Curriculum
            </Text>
            <Heading level="h1" as="h1" margin="xx-small 0 0 0">
              {isStudent ? "Your classes" : "Classes"}
            </Heading>
            <Text size="small" color="secondary" as="p">
              {headerSubtitle}
            </Text>
          </Flex.Item>

          {canManage ? (
            <Flex.Item>
              <Button
                color="primary"
                onClick={() => router.push("/curriculum/manage/classes")}
              >
                New Class
              </Button>
            </Flex.Item>
          ) : null}
        </Flex>
      </View>

      {/* Section header */}
      <View
        as="section"
        display="block"
        aria-label={isStudent ? "My classes" : "Classes"}
      >
        <Flex
          direction="row"
          alignItems="center"
          gap="x-small"
          margin="0 0 small 0"
        >
          <View
            as="span"
            display="inline-block"
            background="primary"
            borderRadius="small"
            padding="xx-small"
          >
            <GraduationCap aria-hidden className="h-4 w-4 text-blue-700" />
          </View>
          <Heading level="h2" as="h2" margin="0">
            {isStudent ? "My Classes" : "Classes"}
          </Heading>
          {/* Numeric count badge — not a status, so a plain rounded
              count span is more appropriate than a Canvas Pill (which
              the codebase reserves for status labels). */}
          <span
            aria-label={`${myClasses.length} ${myClasses.length === 1 ? "class" : "classes"}`}
            className="inline-flex min-w-6 items-center justify-center rounded-full bg-neutral-100 px-1.5 py-0.5 text-[11px] font-bold text-neutral-600"
          >
            {myClasses.length}
          </span>
        </Flex>

        {myClasses.length === 0 ? (
          <CurriculumEmptyState
            icon={<GraduationCap aria-hidden className="h-8 w-8" />}
            title={isStudent ? "No classes yet" : "No classes found"}
            description={
              isStudent
                ? "You haven't been enrolled in any classes yet. Check back later or contact your teacher."
                : "Create your first class to get started."
            }
            action={
              canManage ? (
                <Button
                  color="primary"
                  onClick={() => router.push("/curriculum/manage/classes")}
                >
                  Create Class
                </Button>
              ) : null
            }
          />
        ) : (
          <CourseCardGrid
            classes={myClasses}
            isStudent={isStudent}
            canManage={canManage}
          />
        )}
      </View>
    </View>
    </CurriculumInstUIProvider>
  );
}
