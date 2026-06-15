"use client";

import { InstUISettingsProvider, canvas, Spinner } from "@instructure/ui";

export default function SimulationLoading() {
  return (
    <InstUISettingsProvider theme={canvas}>
      <div className="flex h-dvh w-full items-center justify-center bg-background">
        <Spinner renderTitle="Loading simulation" size="large" />
      </div>
    </InstUISettingsProvider>
  );
}
