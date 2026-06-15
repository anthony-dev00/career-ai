"use client";

import type React from "react";
import { useRouter } from "next/navigation";
import {
  BookOpen,
  Brain,
  ClipboardList,
  FileText,
  Layers,
  MessageSquare,
  Pencil,
  Video,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ProgressBar } from "./ProgressBar";
import { CompletionBadge, type CurriculumProgressStatus } from "./CompletionBadge";
import { LockOverlay } from "./LockOverlay";

// ----- Types -----

export type CurriculumToolType =
  | "LESSON"
  | "QUIZ"
  | "ASSIGNMENT"
  | "VIDEO"
  | "DISCUSSION"
  | "READING"
  | "FLASHCARDS"
  | "NOTES";

export interface CurriculumUnitSummary {
  id: string;
  name: string;
  description: string | null;
  order: number;
  toolType: CurriculumToolType | null;
  teksCode: string | null;
  teksDescription: string | null;
  weekCount: number;
  isUnlocked: boolean;
  completionPercent: number;
}

interface UnitProgressCardProps {
  unit: CurriculumUnitSummary;
  templateId: string;
}

// ----- Tool icon map -----

const TOOL_ICONS: Record<CurriculumToolType, React.ComponentType<{ className?: string }>> = {
  LESSON: BookOpen,
  QUIZ: ClipboardList,
  ASSIGNMENT: Pencil,
  VIDEO: Video,
  DISCUSSION: MessageSquare,
  READING: FileText,
  FLASHCARDS: Layers,
  NOTES: Brain,
};

// ----- Helpers -----

function deriveStatus(
  isUnlocked: boolean,
  completionPercent: number,
): CurriculumProgressStatus {
  if (!isUnlocked) return "NOT_STARTED";
  if (completionPercent === 100) return "COMPLETED";
  if (completionPercent > 0) return "IN_PROGRESS";
  return "NOT_STARTED";
}

function actionLabel(status: CurriculumProgressStatus): string {
  if (status === "COMPLETED") return "Review";
  if (status === "IN_PROGRESS") return "Continue";
  return "Start";
}

// ----- Component -----

export function UnitProgressCard({ unit, templateId }: UnitProgressCardProps) {
  const router = useRouter();

  const status = deriveStatus(unit.isUnlocked, unit.completionPercent);
  const isComplete = status === "COMPLETED";
  const ToolIcon = unit.toolType ? TOOL_ICONS[unit.toolType] : BookOpen;

  const cardVariant = !unit.isUnlocked
    ? "locked"
    : isComplete
      ? "complete"
      : "default";

  function handleAction() {
    if (!unit.isUnlocked) return;
    router.push(`/curriculum/${templateId}/units/${unit.id}`);
  }

  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-lg border bg-card p-5 transition-all duration-200",
        {
          "opacity-60": cardVariant === "locked",
          "border-emerald-500/40 shadow-sm shadow-emerald-500/10":
            cardVariant === "complete",
          "border-border hover:border-border/80 hover:shadow-md":
            cardVariant === "default",
        },
      )}
    >
      {/* Lock overlay must be inside a relative container */}
      {!unit.isUnlocked && (
        <LockOverlay message="Complete previous unit to unlock" />
      )}

      {/* Header row */}
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {/* Unit number badge */}
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground">
            {unit.order}
          </span>

          {/* Tool icon */}
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10">
            <ToolIcon className="h-3.5 w-3.5 text-primary" />
          </div>

          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight text-foreground">
              {unit.name}
            </p>
            {unit.weekCount > 0 && (
              <p className="mt-0.5 text-xs text-muted-foreground">
                {unit.weekCount} {unit.weekCount === 1 ? "week" : "weeks"}
              </p>
            )}
          </div>
        </div>

        <CompletionBadge status={status} className="shrink-0" />
      </div>

      {/* Description */}
      {unit.description && (
        <p className="mb-3 line-clamp-2 text-xs text-muted-foreground">
          {unit.description}
        </p>
      )}

      {/* TEKS badge */}
      {unit.teksCode && (
        <div className="mb-3">
          <Badge
            variant="outline"
            className="text-xs font-mono text-muted-foreground"
          >
            TEKS {unit.teksCode}
          </Badge>
        </div>
      )}

      {/* Progress */}
      <ProgressBar
        value={unit.completionPercent}
        size="sm"
        showLabel
        className="mb-4"
      />

      {/* Action */}
      <Button
        size="sm"
        variant={isComplete ? "outline" : "default"}
        className={cn("w-full", {
          "border-emerald-500/30 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700":
            isComplete,
        })}
        disabled={!unit.isUnlocked}
        onClick={handleAction}
      >
        {actionLabel(status)}
      </Button>
    </div>
  );
}
