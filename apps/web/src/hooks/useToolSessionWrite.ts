"use client";

import { useCallback } from "react";
import type { ToolSessionWritePayload } from "@/lib/curriculum/types";

/**
 * Fire-and-forget POST to the tool-session API.
 * Silently fails — does not block the UI.
 */
export function useToolSessionWrite() {
  return useCallback(
    async (
      classId: string,
      lessonId: string,
      payload: ToolSessionWritePayload,
    ) => {
      try {
        await fetch(
          `/api/curriculum/classes/${classId}/lessons/${lessonId}/tool-session`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
          },
        );
      } catch (err) {
        if (process.env.NODE_ENV === "development") {
          console.error("[useToolSessionWrite] Failed to write tool session", {
            classId,
            lessonId,
            payload,
            error: err instanceof Error ? err.message : err,
          });
        }
      }
    },
    [],
  );
}
