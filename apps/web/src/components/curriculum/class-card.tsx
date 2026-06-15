"use client";

import Link from "next/link";
import {
  BookOpen,
  MoreHorizontal,
  Pencil,
  ArrowRight,
  Users,
  Clock,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { ClassWithDetails } from "@/lib/curriculum/types";

interface ClassCardProps {
  cls: ClassWithDetails;
  onEdit: (cls: ClassWithDetails) => void;
}

export function ClassCard({ cls, onEdit }: ClassCardProps) {
  const hasNotStarted = !cls.startsAt || new Date(cls.startsAt) > new Date();

  return (
    <div className="flex flex-col rounded-xl border border-border bg-white shadow-sm">
      {/* Card body */}
      <div className="flex-1 p-5">
        <div className="mb-1 flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-base font-semibold text-foreground leading-snug">
              {cls.name}
            </h3>
            {hasNotStarted && (
              <span className="inline-flex items-center gap-1 shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-medium text-amber-700">
                <Clock className="size-2.5" />
                Not Started
              </span>
            )}
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7 shrink-0 text-muted-foreground"
                aria-label="Class actions"
              >
                <MoreHorizontal className="size-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={() => onEdit(cls)}>
                <Pencil className="mr-2 size-4" />
                Edit
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>

        {cls.description ? (
          <p className="line-clamp-2 text-sm text-muted-foreground">
            {cls.description}
          </p>
        ) : null}
      </div>

      {/* Card footer meta */}
      <div className="border-t border-border px-5 py-3 flex items-center gap-3">
        {/* Student count */}
        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
          <Users className="size-4 shrink-0" />
          {cls.studentCount} {cls.studentCount === 1 ? "student" : "students"}
        </span>

        {/* Curriculum badge */}
        {cls.curriculum ? (
          <span className="flex items-center gap-1.5 rounded-full bg-primary/10 px-2.5 py-0.5 text-xs font-medium text-primary">
            <BookOpen className="size-3 shrink-0" />
            {cls.curriculum.templateName}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">No curriculum</span>
        )}
      </div>

      {/* Card actions */}
      <div className="border-t border-border px-5 py-3 flex items-center gap-3">
        <Button
          variant="ghost"
          size="sm"
          className="h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground px-0"
          onClick={() => onEdit(cls)}
          aria-label={`Edit ${cls.name}`}
        >
          <Pencil className="size-3.5" />
          Edit
        </Button>

        <Link
          href={`/curriculum/classes/${cls.id}`}
          className="ml-auto flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          View Curriculum
          <ArrowRight className="size-3.5" />
        </Link>

        <Link
          href={`/curriculum/manage/classes/${cls.id}/students`}
          className="flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
        >
          Manage Students
          <ArrowRight className="size-3.5" />
        </Link>
      </div>
    </div>
  );
}
