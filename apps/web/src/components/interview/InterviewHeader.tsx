"use client";

import React from "react";
import { StartTutorialButton } from "./StartTutorialButton";

export interface InterviewHeaderProps {
  title: string;
  showTutorial?: boolean;
}

export function InterviewHeader({ title, showTutorial = true }: InterviewHeaderProps) {
  return (
    <div className="flex items-center justify-between mb-6" data-tour="interview-landing">
      <h1 className="text-2xl font-bold">{title}</h1>
      {showTutorial && (
        <StartTutorialButton moduleId="interview" />
      )}
    </div>
  );
}
