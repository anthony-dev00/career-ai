"use client";

import React, { useCallback, useState } from "react";
import { Button, Spinner } from "@instructure/ui";
import { BookOpen } from "lucide-react";

export interface StartTutorialButtonProps {
  moduleId: string;
  onStart?: () => void;
}

export function StartTutorialButton({ moduleId, onStart }: StartTutorialButtonProps) {
  const [isLoading, setIsLoading] = useState(false);

  const handleStart = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/tour/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ moduleId, completed: false }),
      });
      if (!res.ok) {
        // Surface the failure instead of pretending the tour was reset.
        console.error(
          `[StartTutorialButton] Failed to reset tour for "${moduleId}":`,
          res.status,
        );
        return;
      }
      onStart?.();
      window.location.reload();
    } catch (error) {
      console.error("[StartTutorialButton] Network error resetting tour:", error);
    } finally {
      setIsLoading(false);
    }
  }, [moduleId, onStart]);

  return (
    <Button
      color="secondary"
      size="small"
      onClick={handleStart}
      interaction={isLoading ? "disabled" : "enabled"}
      data-testid="start-tutorial-button"
      renderIcon={
        isLoading ? (
          <Spinner renderTitle="Loading" size="x-small" />
        ) : (
          <BookOpen aria-hidden className="h-4 w-4" />
        )
      }
    >
      {isLoading ? "Loading..." : "Start Tutorial"}
    </Button>
  );
}
