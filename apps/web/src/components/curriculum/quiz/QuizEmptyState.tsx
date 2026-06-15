"use client";

import { ArrowLeft, ClipboardList } from "lucide-react";
import { Button } from "@instructure/ui";
import { AssessmentPage } from "@/components/curriculum/assessment";
import { CurriculumEmptyState } from "@/components/curriculum/course-home/CurriculumEmptyState";

interface QuizEmptyStateProps {
  onBack: () => void;
}

export function QuizEmptyState({ onBack }: QuizEmptyStateProps) {
  return (
    <AssessmentPage width="narrow">
      <CurriculumEmptyState
        icon={<ClipboardList className="h-8 w-8" aria-hidden />}
        title="No questions yet"
        description="This quiz has no questions configured."
        action={
          <Button
            color="secondary"
            onClick={onBack}
            renderIcon={<ArrowLeft aria-hidden className="h-4 w-4" />}
          >
            Go Back
          </Button>
        }
      />
    </AssessmentPage>
  );
}
