"use client";

import { useMemo } from "react";
import { InstUISettingsProvider, canvas } from "@instructure/ui";

export function StudentInstUIProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  // A fresh Map per mount ensures the @instructure/ui ID counter starts at 0
  // on both server (SSR) and client, preventing hydration mismatches caused by
  // the library's default global counter accumulating across server requests.
  const instanceCounterMap = useMemo(() => new Map(), []);

  return (
    <InstUISettingsProvider theme={canvas} instanceCounterMap={instanceCounterMap}>
      {children}
    </InstUISettingsProvider>
  );
}
