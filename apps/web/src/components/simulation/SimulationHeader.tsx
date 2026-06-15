"use client";

import React from "react";

export interface SimulationHeaderProps {
  title?: string;
  subtitle?: string;
  showTutorial?: boolean;
}

export function SimulationHeader({
  title = "Work Simulation",
  subtitle = "Practice real-world workplace scenarios with AI-powered guidance.",
}: SimulationHeaderProps) {
  return (
    <div className="space-y-2" data-tour="simulation-landing">
      <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
      <p className="text-sm text-slate-600">{subtitle}</p>
    </div>
  );
}
