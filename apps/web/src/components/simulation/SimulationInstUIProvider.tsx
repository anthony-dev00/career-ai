"use client";

import { useMemo } from "react";
import { InstUISettingsProvider, canvas } from "@instructure/ui";

export function SimulationInstUIProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const instanceCounterMap = useMemo(() => new Map(), []);

  return (
    <InstUISettingsProvider theme={canvas} instanceCounterMap={instanceCounterMap}>
      {children}
    </InstUISettingsProvider>
  );
}
