"use client";

import { InstUISettingsProvider, canvas } from "@instructure/ui";
import type { ReactNode } from "react";

const instanceCounterMap = new Map<string, number>();

export function CurriculumInstUIProvider({ children }: { children: ReactNode }) {
  return (
    <InstUISettingsProvider theme={canvas} instanceCounterMap={instanceCounterMap}>
      {children}
    </InstUISettingsProvider>
  );
}
