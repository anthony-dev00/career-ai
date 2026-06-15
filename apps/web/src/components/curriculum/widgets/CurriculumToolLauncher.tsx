"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { Button } from "@instructure/ui";
import { TOOL_ROUTE_MAP } from "@/lib/curriculum/constants";
import { encodeToolLaunchContext } from "@/lib/curriculum/tool-launch";
import type { CurriculumToolType } from "@/lib/curriculum/types";
import { TOOL_ICONS } from "./constants";

export interface CurriculumToolLauncherProps {
  toolType: CurriculumToolType;
  label: string;
  context?: Record<string, unknown>;
  lessonId: string;
  classId: string;
}

export function CurriculumToolLauncher({
  toolType,
  label,
  context,
  lessonId,
  classId,
}: CurriculumToolLauncherProps) {
  const router = useRouter();
  const [isLaunching, setIsLaunching] = useState(false);

  const baseRoute = TOOL_ROUTE_MAP[toolType];
  if (!baseRoute) return null;

  const ToolIcon = TOOL_ICONS[toolType] ?? ExternalLink;

  function handleLaunch() {
    setIsLaunching(true);

    const params = new URLSearchParams({
      fromLesson: "true",
      curriculumLessonId: lessonId,
      curriculumClassId: classId,
      returnTo:
        typeof window !== "undefined"
          ? `${window.location.pathname}${window.location.search}`
          : "",
    });

    if (context) {
      params.set(
        "context",
        encodeToolLaunchContext({
          script: typeof context.script === "string" ? context.script : null,
          careerCluster:
            typeof context.careerCluster === "string"
              ? context.careerCluster
              : null,
          role: typeof context.role === "string" ? context.role : null,
        }),
      );
    }

    router.push(`${baseRoute}?${params.toString()}`);
  }

  return (
    <Button
      color="primary"
      onClick={handleLaunch}
      interaction={isLaunching ? "disabled" : "enabled"}
      renderIcon={<ToolIcon className="h-4 w-4" />}
    >
      {isLaunching ? "Opening…" : label}
    </Button>
  );
}
