"use client";

import Link from "next/link";
import {
  TrendingUp,
  BarChart3,
  CheckCircle,
  FileQuestion,
  ClipboardCheck,
  ChevronRight,
  Lock,
  Unlock,
  BookOpen,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import type { StudentProgressMap, UnitProgress, WeekProgress } from "@/lib/curriculum/types";

interface StudentProgressClientProps {
  progress: StudentProgressMap;
  classId: string;
}

function WeekRow({ week }: { week: WeekProgress }) {
  const lessonLabel = week.lessonsCompleted === week.lessonsTotal
    ? `${week.lessonsTotal} lessons done`
    : `${week.lessonsCompleted} of ${week.lessonsTotal} lessons`;

  return (
    <div className="flex flex-col gap-2 rounded-lg bg-secondary/20 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3">
        <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide min-w-[60px]">
          Week {week.weekNumber}
        </span>
        <div className="flex items-center gap-1.5 text-sm text-foreground">
          <BookOpen className="h-3.5 w-3.5 text-muted-foreground" />
          <span>
            {lessonLabel}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-2 flex-wrap">
        {/* Quiz score badge */}
        {week.quizBestScore !== null && (
          <Badge
            variant="secondary"
            className="bg-primary/10 text-primary border-0 gap-1"
          >
            <FileQuestion className="h-3 w-3" />
            {week.quizBestScore}% quiz
          </Badge>
        )}

        {/* Test pass/fail badge */}
        {week.testPassed !== null && (
          <Badge
            variant="secondary"
            className={
              week.testPassed
                ? "bg-emerald-100 text-emerald-700 border-0 gap-1"
                : "bg-red-100 text-red-700 border-0 gap-1"
            }
          >
            <ClipboardCheck className="h-3 w-3" />
            {week.testPassed ? "Pass" : "Fail"}
          </Badge>
        )}
      </div>
    </div>
  );
}

function UnitCard({
  unit,
  index,
  classId,
}: {
  unit: UnitProgress;
  index: number;
  classId: string;
}) {
  const isCompleted = unit.completionPercent >= 100;

  // Unit number badge state
  const unitBadgeClass = isCompleted
    ? "bg-emerald-100 text-emerald-700"
    : unit.isUnlocked
      ? "bg-primary/10 text-primary"
      : "bg-secondary/30 text-muted-foreground";

  return (
    <div className="rounded-xl border border-border bg-white shadow-sm overflow-hidden">
      {/* Unit header */}
      <div className="px-6 py-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-4">
            {/* Unit number badge */}
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${unitBadgeClass}`}
            >
              {isCompleted ? (
                <CheckCircle className="h-5 w-5" />
              ) : (
                <span className="text-sm font-bold">{index + 1}</span>
              )}
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-base font-semibold text-foreground">
                  {unit.unitName}
                </h3>
                {/* Lock/unlock badge */}
                {unit.isUnlocked ? (
                  <Badge
                    variant="secondary"
                    className="bg-primary/10 text-primary border-0 gap-1"
                  >
                    <Unlock className="h-3 w-3" />
                    Unlocked
                  </Badge>
                ) : (
                  <Badge
                    variant="outline"
                    className="text-muted-foreground gap-1"
                  >
                    <Lock className="h-3 w-3" />
                    Locked
                  </Badge>
                )}
              </div>

              {/* Progress bar */}
              <div className="mt-3 flex items-center gap-3">
                <Progress
                  value={unit.completionPercent}
                  className="h-2 flex-1"
                />
                <span className="text-sm font-medium text-foreground tabular-nums min-w-[40px] text-right">
                  {unit.completionPercent}%
                </span>
              </div>
            </div>
          </div>

          {/* View button */}
          <div className="shrink-0 sm:ml-2">
            <Button
              variant="outline"
              size="sm"
              disabled={!unit.isUnlocked}
              asChild={unit.isUnlocked}
            >
              {unit.isUnlocked ? (
                <Link
                  href={`/curriculum/classes/${classId}/units/${unit.unitId}`}
                >
                  View
                </Link>
              ) : (
                <span>View</span>
              )}
            </Button>
          </div>
        </div>
      </div>

      {/* Week rows */}
      {unit.weeks.length > 0 && (
        <div className="border-t border-border px-6 py-4">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {unit.weeks.map((week) => (
              <WeekRow key={week.weekId} week={week} />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function StudentProgressClient({
  progress,
  classId,
}: StudentProgressClientProps) {
  return (
    <div className="min-h-screen bg-background">
      {/* Breadcrumb */}
      <div className="border-b border-border bg-white px-6 py-3">
        <nav className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Link
            href="/curriculum"
            className="hover:text-foreground transition-colors"
          >
            Curriculum
          </Link>
          <ChevronRight className="h-3.5 w-3.5" />
          <span className="text-foreground font-medium">My Progress</span>
        </nav>
      </div>

      <div className="max-w-3xl mx-auto px-4 py-10 sm:px-6">
        {/* Overall score card */}
        <div className="mb-10 rounded-2xl border border-border bg-white shadow-sm px-8 py-8 flex flex-col items-center text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-primary/10 mb-4">
            <TrendingUp className="h-8 w-8 text-primary" />
          </div>
          <p className="text-sm font-medium text-muted-foreground uppercase tracking-widest mb-1">
            Overall Completion
          </p>
          <p className="text-6xl font-bold text-foreground tabular-nums leading-none mb-6">
            {progress.overallPercent}
            <span className="text-3xl text-muted-foreground">%</span>
          </p>
          <div className="w-full max-w-sm">
            <Progress value={progress.overallPercent} className="h-3" />
          </div>
          <p className="mt-3 text-sm text-muted-foreground">
            {progress.overallPercent === 100
              ? "🎉 All units complete!"
              : progress.overallPercent > 0
                ? "Keep going — you're making great progress."
                : "Start your first unit to begin tracking progress."}
          </p>
        </div>

        {/* Unit cards */}
        <div className="flex flex-col gap-5">
          {progress.units.length === 0 ? (
            <div className="rounded-xl border border-border bg-white shadow-sm px-8 py-12 flex flex-col items-center text-center">
              <BarChart3 className="h-10 w-10 text-muted-foreground mb-3" />
              <p className="text-base font-medium text-foreground">
                No units available yet
              </p>
              <p className="text-sm text-muted-foreground mt-1">
                Check back once your teacher has set up the curriculum.
              </p>
            </div>
          ) : (
            progress.units.map((unit, i) => (
              <UnitCard key={unit.unitId} unit={unit} index={i} classId={classId} />
            ))
          )}
        </div>
      </div>
    </div>
  );
}
