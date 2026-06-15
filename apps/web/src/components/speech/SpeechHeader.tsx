"use client";

import React from "react";
import { StartTutorialButton } from "@/components/tour/StartTutorialButton";

export interface SpeechHeaderProps {
  title: string;
  subtitle?: string;
  showTutorial?: boolean;
}

export function SpeechHeader({ title, subtitle, showTutorial = true }: SpeechHeaderProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3" data-tour="speech-header">
      <div className="flex items-center gap-2">
        <div className="h-6 w-1.5 rounded-full bg-blue-700" />
        <div>
          <p className="text-base font-bold text-slate-900">{title}</p>
          {subtitle ? <p className="text-sm text-slate-600">{subtitle}</p> : null}
        </div>
      </div>
      {showTutorial ? (
        <StartTutorialButton moduleId="speech" />
      ) : null}
    </div>
  );
}
