"use client";

import { useMemo } from "react";
import { InstUISettingsProvider, canvas } from "@instructure/ui";

/**
 * Provider for the unified AI-module shells (CV / Speech / Interview /
 * Simulations overview + results). Mirrors the per-module providers
 * (Curriculum, Speech, Interview, Simulation, Portfolio) so the same
 * theme + hydration-safe counter map applies everywhere our InstUI
 * primitives render.
 *
 * Mount this once per module layout (or page) so InstUI components
 * inside OverviewShell / ResultsShell pick up the Canvas theme.
 */
export function AiModulesInstUIProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const instanceCounterMap = useMemo(() => new Map(), []);
  return (
    <InstUISettingsProvider
      theme={canvas}
      instanceCounterMap={instanceCounterMap}
    >
      {children}
    </InstUISettingsProvider>
  );
}
