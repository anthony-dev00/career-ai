"use client";

import { useRouter, usePathname } from "next/navigation";
import { Button, Flex, Text, View } from "@instructure/ui";
import { Play, BookOpen } from "lucide-react";
import { getTourGroupByStep } from "@/lib/tour/page-steps";
import { useOptionalTourStatus } from "./TourStatusProvider";

/**
 * Persistent banner that surfaces when the page tour is in progress
 * (and the user is not on the saved-step page) or when the main tour is
 * complete but the interview module tour has not been started.
 *
 * No local dismissal — the only way for this banner to disappear is for
 * the underlying tour state to advance (resume + complete, or start the
 * module tour).
 */
export function ResumeTourBanner() {
  const router = useRouter();
  const pathname = usePathname();
  const ctx = useOptionalTourStatus();
  if (!ctx) return null;

  const { page, modules } = ctx;
  const interview = modules.interview;

  const showResumeBanner = !page.completed && page.currentStep > 0;
  const showModulePrompt =
    page.completed &&
    interview &&
    !interview.completed &&
    pathname !== "/interview" &&
    pathname !== "/interview/new";

  if (showResumeBanner) {
    const group = getTourGroupByStep(page.currentStep);
    if (!group) return null;
    return (
      <View
        as="div"
        data-testid="resume-tour-banner"
        background="brand"
        borderRadius="pill"
        shadow="above"
        padding="x-small medium"
        className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2"
      >
        <Flex direction="row" alignItems="center" gap="small">
          <Flex.Item>
            <Text size="small" weight="bold" color="primary-inverse">
              Tour in progress: {group.title}
            </Text>
          </Flex.Item>
          <Flex.Item>
            <Button
              size="small"
              color="primary-inverse"
              onClick={() => router.push(group.page)}
              renderIcon={<Play aria-hidden className="h-3 w-3" />}
            >
              Resume
            </Button>
          </Flex.Item>
        </Flex>
      </View>
    );
  }

  if (showModulePrompt) {
    const handleStart = async () => {
      try {
        await fetch("/api/tour/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ moduleId: "interview", completed: false }),
        });
      } catch {
        /* silent */
      }
      ctx.setOptimistic({
        modules: { interview: { completed: false, currentStep: 0 } },
      });
      router.push("/interview/new");
    };
    return (
      <View
        as="div"
        data-testid="module-tour-prompt"
        background="brand"
        borderRadius="pill"
        shadow="above"
        padding="x-small medium"
        className="fixed bottom-4 left-1/2 z-50 -translate-x-1/2"
      >
        <Flex direction="row" alignItems="center" gap="small">
          <Flex.Item>
            <BookOpen aria-hidden className="h-4 w-4 text-white" />
          </Flex.Item>
          <Flex.Item>
            <Text size="small" weight="bold" color="primary-inverse">
              Want to learn about AI Interview?
            </Text>
          </Flex.Item>
          <Flex.Item>
            <Button
              size="small"
              color="primary-inverse"
              onClick={handleStart}
              renderIcon={<Play aria-hidden className="h-3 w-3" />}
            >
              Start Tutorial
            </Button>
          </Flex.Item>
        </Flex>
      </View>
    );
  }

  return null;
}
