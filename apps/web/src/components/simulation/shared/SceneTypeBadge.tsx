"use client";

import React from "react";
import type { ComponentType } from "react";
import {
  FileText,
  MousePointerClick,
  Layers,
  MessageSquare,
} from "lucide-react";
import { Pill } from "@instructure/ui";

const sceneTypeIcon: Record<string, ComponentType<{ className?: string }>> = {
  DESCRIPTION: FileText,
  CHOICE: MousePointerClick,
  CLASSIFY: Layers,
  INTERACTION: MessageSquare,
};

const sceneTypeLabel: Record<string, string> = {
  DESCRIPTION: "Read",
  CHOICE: "Choose",
  CLASSIFY: "Classify",
  INTERACTION: "Interact",
};

export function SceneTypeBadge({
  type,
  className,
}: {
  type: string;
  className?: string;
}) {
  const Icon = sceneTypeIcon[type] || FileText;
  const label = sceneTypeLabel[type] || type;

  return (
    <span className={className}>
      <Pill renderIcon={<Icon className="size-2.5" />}>
        {label}
      </Pill>
    </span>
  );
}

export function getSceneTypeIcon(type: string) {
  return sceneTypeIcon[type] || FileText;
}

export function getSceneTypeLabel(type: string) {
  return sceneTypeLabel[type] || type;
}
