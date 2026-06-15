"use client";

// Re-export of the shared StartTutorialButton so existing imports keep working.
// Prefer importing from `@/components/tour/StartTutorialButton` directly in new
// code — this shim exists only to avoid a churny rename.
export {
  StartTutorialButton,
  type StartTutorialButtonProps,
} from "@/components/tour/StartTutorialButton";
