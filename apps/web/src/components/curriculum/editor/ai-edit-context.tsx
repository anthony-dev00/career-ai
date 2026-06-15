"use client";

/**
 * Shared AI-edit context for the Plate editor.
 *
 * `CurriculumEditor` is passed an optional `aiEdit` prop. We make that
 * context available to every element component so they can render the
 * Layer 2 `AiElementMenu` without each element having to accept the
 * config as a prop. Element components read this via `useAiEditContext`.
 */
import { createContext, useContext } from "react";

import type { AiEditTarget } from "@/lib/curriculum/ai-edit-client";

export interface AiEditContextValue {
  /** Where accepted AI edits should land (class / master / branch). */
  target: AiEditTarget;
  gradeLevel?: number;
}

const AiEditContext = createContext<AiEditContextValue | null>(null);

export function AiEditProvider({
  value,
  children,
}: {
  value: AiEditContextValue | null;
  children: React.ReactNode;
}) {
  return (
    <AiEditContext.Provider value={value}>{children}</AiEditContext.Provider>
  );
}

/**
 * Returns the active AI-edit config, or `null` when the editor is
 * running in a context that shouldn't expose AI edits (admin raw
 * viewer, read-only student view, etc.).
 */
export function useAiEditContext(): AiEditContextValue | null {
  return useContext(AiEditContext);
}
