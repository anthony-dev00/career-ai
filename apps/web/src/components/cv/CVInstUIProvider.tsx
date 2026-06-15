"use client";

import { InstUISettingsProvider, canvas } from "@instructure/ui";
import type { ReactNode } from "react";

// Dedicated InstUI provider for CV / Resume Builder surfaces. Mirrors the
// CurriculumInstUIProvider pattern landed in THO-352/THO-354. We keep the
// instanceCounterMap stable across renders so generated ids stay
// deterministic between SSR + hydration.
const instanceCounterMap = new Map<string, number>();

export function CVInstUIProvider({ children }: { children: ReactNode }) {
  return (
    <InstUISettingsProvider theme={canvas} instanceCounterMap={instanceCounterMap}>
      {children}
    </InstUISettingsProvider>
  );
}
