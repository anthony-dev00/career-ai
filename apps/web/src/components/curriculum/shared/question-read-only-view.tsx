"use client";

import { Pencil } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MarkdownContent } from "@/components/curriculum/shared/markdown-content";
import type { CurriculumQuestionDetail } from "@/lib/curriculum/types";
import { OPTION_LETTERS } from "@/lib/curriculum/constants";

interface QuestionReadOnlyViewProps {
  question: CurriculumQuestionDetail;
  onEdit: () => void;
}

export function QuestionReadOnlyView({ question, onEdit }: QuestionReadOnlyViewProps) {
  return (
    <div className="rounded-xl border border-border bg-white shadow-sm">
      <div className="p-5 space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Q{question.order}
            </span>
            {question.teksCode ? (
              <Badge variant="secondary" className="text-xs">
                {question.teksCode}
              </Badge>
            ) : null}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="h-7 gap-1.5 text-xs text-muted-foreground hover:text-foreground shrink-0"
            onClick={onEdit}
            aria-label="Edit question"
          >
            <Pencil className="size-3.5" />
            Edit
          </Button>
        </div>

        {/* Question text */}
        <div className="text-sm font-medium text-foreground leading-snug">
          <MarkdownContent>{question.questionText}</MarkdownContent>
        </div>

        {/* Options */}
        <div className="space-y-1.5">
          {question.options.map((option, index) => (
            <div
              key={option.id ?? `opt-${index}`}
              className={
                option.isCorrect
                  ? "flex items-start gap-2.5 rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800"
                  : "flex items-start gap-2.5 rounded-lg bg-secondary/30 px-3 py-2 text-foreground"
              }
            >
              <span className="mt-px text-xs font-semibold shrink-0">
                {OPTION_LETTERS[index]}
              </span>
              <div className="text-sm">
                <MarkdownContent>{option.text}</MarkdownContent>
              </div>
            </div>
          ))}
        </div>

        {/* Explanation */}
        {question.explanation ? (
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">
              Explanation
            </p>
            <div className="text-sm text-muted-foreground">
              <MarkdownContent>{question.explanation}</MarkdownContent>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
