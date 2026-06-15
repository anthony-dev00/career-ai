"use client";

import { CurriculumViewer } from "@/components/curriculum/editor/CurriculumViewer";
import { CurriculumInstUIProvider } from "@/components/curriculum/CurriculumInstUIProvider";

interface DocViewTabProps {
  plate: unknown[];
  variant: "admin" | "student";
}

/**
 * Read-only Plate rendering of the current doc HEAD.
 *
 * Two render variants:
 *   - "admin"   → bare CurriculumViewer (default Plate styles, compact)
 *   - "student" → wrapped in CurriculumInstUIProvider so the page shows
 *                 exactly what a student sees (Canvas / InstUI typography,
 *                 numbered section bubbles, the 5-min badge, etc.)
 */
export function DocViewTab({ plate, variant }: DocViewTabProps) {
  if (variant === "student") {
    return (
      <CurriculumInstUIProvider>
        <CurriculumViewer content={plate} variant="student" />
      </CurriculumInstUIProvider>
    );
  }
  return <CurriculumViewer content={plate} />;
}
