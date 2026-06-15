"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ExternalLink } from "lucide-react";
import { TOOL_ROUTE_MAP, TOOL_DISPLAY_NAMES, SCRIPT_URL_LIMIT } from "@/lib/curriculum/constants";
import type { ToolActivityConfig } from "@/lib/curriculum/types";

interface ToolActivityLauncherProps {
  config: ToolActivityConfig;
  classId: string;
  lessonId: string;
  returnPath: string;
}

/**
 * Renders a launch button that navigates the user to the configured external tool or CV builder for the given class/lesson.
 *
 * The button constructs query parameters from `config`, `classId`, `lessonId`, and `returnPath`, performs a server-created session flow when launching a blank CV, and navigates via the Next.js router. On CV session creation failure, an error toast is shown.
 *
 * @param config - Configuration describing which tool to launch and any tool-specific parameters
 * @param classId - Curriculum class identifier to include in the launch context
 * @param lessonId - Curriculum lesson identifier to include in the launch context
 * @param returnPath - Path to return to after the external tool completes
 * @returns The button element that triggers the launch, or `null` when no route is available for the configured tool
 */
export function ToolActivityLauncher({
  config,
  classId,
  lessonId,
  returnPath,
}: ToolActivityLauncherProps) {
  const router = useRouter();
  const [isLaunching, setIsLaunching] = useState(false);

  const baseRoute = TOOL_ROUTE_MAP[config.toolType];
  const isWorkSimulation = config.toolType === "WORK_SIMULATION";
  const isSpeechCoach = config.toolType === "SPEECH_COACH";
  const isCvBlank =
    config.toolType === "CV_ANALYSIS" &&
    config.additionalParams?.["mode"] === "blank";

  if (!baseRoute && !isCvBlank) return null;

  const handleLaunch = async () => {
    // ── CV blank mode: create session server-side, then deep-link to builder ──
    if (isCvBlank) {
      setIsLaunching(true);
      try {
        const res = await fetch("/api/cv/sessions/blank", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            cluster: config.careerCluster,
            role: config.jobRole,
            curriculumLessonId: lessonId,
          }),
        });

        if (!res.ok) throw new Error("Failed to create blank CV session");

        const { session_id } = (await res.json()) as { session_id: string };

        const params = new URLSearchParams({
          returnTo: returnPath,
          curriculumClassId: classId,
          curriculumLessonId: lessonId,
        });

        router.push(`/cv/${session_id}/builder?${params.toString()}`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Failed to launch tool. Please try again.");
        setIsLaunching(false);
      }
      return;
    }

    // ── All other tool types ──────────────────────────────────────────────
    const params = new URLSearchParams();

    if (config.careerCluster) params.set("cluster", config.careerCluster);
    if (config.jobRole) {
      params.set("role", config.jobRole);
      params.set("job", config.jobRole);
    }

    if (isWorkSimulation) {
      params.set("fromLesson", "true");
    }

    if (isSpeechCoach) {
      params.set("fromLesson", "true");
      params.set("curriculum", "true");
      const script = config.script ?? config.additionalParams?.["script"];
      window.sessionStorage.removeItem("curriculum-speech-script");
      if (script) {
        if (script.length > SCRIPT_URL_LIMIT) {
          window.sessionStorage.setItem("curriculum-speech-script", script);
        } else {
          params.set("script", script);
        }
      }
    }

    if (config.additionalParams) {
      Object.entries(config.additionalParams).forEach(([key, value]) => {
        if (isSpeechCoach && key === "script") return;
        params.set(key, value);
      });
    }

    params.set("returnTo", returnPath);
    params.set("curriculumClassId", classId);
    params.set("curriculumLessonId", lessonId);

    router.push(`${baseRoute}?${params.toString()}`);
  };

  return (
    // w-full on mobile so the button spans the full content width;
    // sm:w-auto lets it shrink back to content width on larger screens.
    <Button onClick={handleLaunch} disabled={isLaunching} className="w-full sm:w-auto">
      <ExternalLink className="h-4 w-4" />
      {isLaunching ? "Opening…" : `Launch ${TOOL_DISPLAY_NAMES[config.toolType]}`}
    </Button>
  );
}
