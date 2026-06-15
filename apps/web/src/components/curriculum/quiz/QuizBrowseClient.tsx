"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ClipboardList, Eye } from "lucide-react";
import { Button } from "@instructure/ui";
import {
  AssessmentHero,
  AssessmentPage,
  AssessmentStatusBanner,
  AssessmentTopBar,
  type AssessmentTrailItem,
} from "@/components/curriculum/assessment";
import { QuestionEditor } from "@/components/curriculum/question-editor";
import { QuestionReadOnlyView } from "@/components/curriculum/shared/question-read-only-view";
import type { CurriculumQuestionDetail } from "@/lib/curriculum/types";

interface StaffQuizData {
  id: string;
  title: string;
  questions: CurriculumQuestionDetail[];
}

interface QuizBrowseClientProps {
  quiz: StaffQuizData;
  classId: string;
  unitTitle: string;
  weekTitle: string;
}

export function QuizBrowseClient({
  quiz,
  classId,
  unitTitle,
  weekTitle,
}: QuizBrowseClientProps) {
  const router = useRouter();
  const [questions, setQuestions] = useState(quiz.questions);
  const [editingId, setEditingId] = useState<string | null>(null);
  const trail: AssessmentTrailItem[] = [
    { label: unitTitle },
    { label: weekTitle },
    { label: quiz.title },
  ];

  useEffect(() => {
    setQuestions(quiz.questions);
  }, [quiz.questions]);

  function handleQuestionSaved(updated: CurriculumQuestionDetail) {
    setQuestions((previous) =>
      previous.map((question) => (question.id === updated.id ? updated : question)),
    );
    setEditingId(null);
  }

  function handleViewAsStudent() {
    const url = new URL(window.location.href);
    url.searchParams.set("viewAs", "student");
    router.push(url.pathname + url.search);
  }

  return (
    <AssessmentPage width="narrow">
      <AssessmentTopBar
        trail={trail}
        action={
          <Button
            color="secondary"
            size="small"
            onClick={handleViewAsStudent}
            renderIcon={<Eye aria-hidden className="h-4 w-4" />}
          >
            View As Student
          </Button>
        }
      />

      <AssessmentHero
        eyebrow="Staff quiz builder"
        title={quiz.title}
        description={`${questions.length} ${questions.length === 1 ? "question" : "questions"}`}
        icon={<ClipboardList className="size-5" aria-hidden />}
      />

      {questions.length === 0 ? (
        <AssessmentStatusBanner tone="neutral" title="No questions yet">
          Add questions from the curriculum editor before students take this quiz.
        </AssessmentStatusBanner>
      ) : (
        <div className="space-y-4">
          {questions.map((question) =>
            editingId === question.id ? (
              <QuestionEditor
                key={question.id}
                question={question}
                classId={classId}
                onSave={handleQuestionSaved}
                onCancel={() => setEditingId(null)}
              />
            ) : (
              <QuestionReadOnlyView
                key={question.id}
                question={question}
                onEdit={() => setEditingId(question.id)}
              />
            ),
          )}
        </div>
      )}

      <div>
        <Button
          color="secondary"
          onClick={() => router.push(`/curriculum/classes/${classId}`)}
          renderIcon={<ArrowLeft aria-hidden className="h-4 w-4" />}
        >
          Back
        </Button>
      </div>
    </AssessmentPage>
  );
}
