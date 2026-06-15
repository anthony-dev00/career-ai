"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  AlertTriangle,
  GripVertical,
  Plus,
  Trash2,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Badge } from "@/components/ui/badge";
import { BasicMarkdownEditor } from "@/components/curriculum/shared/basic-markdown-editor";
import type { CurriculumQuestionDetail, QuestionOption } from "@/lib/curriculum/types";
import { OPTION_LETTERS } from "@/lib/curriculum/constants";
import { validateQuestionEdit } from "@/lib/curriculum/validation";
import { QuestionReadOnlyView } from "@/components/curriculum/shared/question-read-only-view";

interface QuestionEditorProps {
  question: CurriculumQuestionDetail;
  classId: string;
  onSave?: (updatedQuestion: CurriculumQuestionDetail) => void;
  onCancel?: () => void;
}


export function QuestionEditor({
  question,
  classId,
  onSave,
  onCancel,
}: QuestionEditorProps) {
  // savedQuestion tracks the latest persisted state for the read-only view.
  // If the parent needs to swap in a different question, use key={question.id}
  // on this component rather than syncing via useEffect.
  const [savedQuestion, setSavedQuestion] = useState(question);
  const [isEditing, setIsEditing] = useState(false);
  const [questionText, setQuestionText] = useState(question.questionText);
  const [options, setOptions] = useState<QuestionOption[]>(question.options);
  const [explanation, setExplanation] = useState(question.explanation ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function enterEdit() {
    setQuestionText(savedQuestion.questionText);
    setOptions(savedQuestion.options);
    setExplanation(savedQuestion.explanation ?? "");
    setError(null);
    setIsEditing(true);
  }

  function handleCancel() {
    setQuestionText(savedQuestion.questionText);
    setOptions(savedQuestion.options);
    setExplanation(savedQuestion.explanation ?? "");
    setError(null);
    setIsEditing(false);
    onCancel?.();
  }

  function handleOptionTextChange(id: string, text: string) {
    setOptions((prev) => prev.map((o) => (o.id === id ? { ...o, text } : o)));
  }

  function handleCorrectChange(id: string) {
    setOptions((prev) =>
      prev.map((o) => ({ ...o, isCorrect: o.id === id })),
    );
  }

  function handleRemoveOption(id: string) {
    if (options.length <= 2) return;
    const removed = options.find((o) => o.id === id);
    const remaining = options.filter((o) => o.id !== id);
    if (removed?.isCorrect) {
      remaining[0] = { ...remaining[0], isCorrect: true };
    }
    setOptions(remaining);
  }

  function handleAddOption() {
    if (options.length >= 4) return;
    setOptions((prev) => [
      ...prev,
      { id: crypto.randomUUID(), text: "", isCorrect: false },
    ]);
  }

  async function handleSave() {
    const validationError = validateQuestionEdit(questionText, options);
    if (validationError) {
      setError(validationError);
      return;
    }

    setError(null);
    setPending(true);

    try {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/questions/${savedQuestion.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            questionText: questionText.trim(),
            options: options.map((o) => ({
              id: o.id,
              text: o.text.trim(),
              isCorrect: o.isCorrect,
            })),
            explanation: explanation.trim() || null,
          }),
        },
      );

      if (!res.ok) {
        setError("Failed to save. Please try again.");
        return;
      }

      const body = await res.json();
      const updated: CurriculumQuestionDetail = body.data;

      setSavedQuestion(updated);
      setIsEditing(false);
      toast.success("Question saved");
      onSave?.(updated);
    } catch {
      setError("Failed to save. Please try again.");
      toast.error("Failed to save question");
    } finally {
      setPending(false);
    }
  }

  if (!isEditing) {
    return <QuestionReadOnlyView question={savedQuestion} onEdit={enterEdit} />;
  }

  const correctId = options.find((o) => o.isCorrect)?.id ?? "";

  return (
    <div className="rounded-xl border-2 border-primary/30 bg-white shadow-sm">
      <div className="p-5 space-y-4">
        {/* Header */}
        <div className="flex items-center gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            Q{savedQuestion.order}
          </span>
          {savedQuestion.teksCode ? (
            <Badge variant="secondary" className="text-xs">
              {savedQuestion.teksCode}
            </Badge>
          ) : null}
        </div>

        {/* Error banner */}
        {error ? (
          <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        {/* Question text */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            Question
          </label>
          <BasicMarkdownEditor
            key={`q-${savedQuestion.id}-${isEditing}`}
            value={questionText}
            onChange={setQuestionText}
            placeholder="Enter question text"
            disabled={pending}
            minHeight="80px"
          />
        </div>

        {/* Options */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            Options
          </label>
          <RadioGroup
            value={correctId}
            onValueChange={handleCorrectChange}
            className="space-y-2"
          >
            {options.map((option, index) => (
              <div key={option.id} className="flex items-center gap-2">
                <GripVertical className="size-4 shrink-0 text-muted-foreground/40 cursor-grab" />
                <RadioGroupItem
                  value={option.id}
                  id={`option-${option.id}`}
                  aria-label={`Mark option ${OPTION_LETTERS[index]} as correct`}
                  disabled={pending}
                />
                <span className="w-5 shrink-0 text-xs font-medium text-muted-foreground">
                  {OPTION_LETTERS[index]}
                </span>
                <Input
                  id={`option-input-${option.id}`}
                  aria-label={`Option ${OPTION_LETTERS[index]} text`}
                  value={option.text}
                  onChange={(e) =>
                    handleOptionTextChange(option.id, e.target.value)
                  }
                  placeholder={`Option ${OPTION_LETTERS[index]}`}
                  disabled={pending}
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive"
                  onClick={() => handleRemoveOption(option.id)}
                  disabled={pending || options.length <= 2}
                  aria-label={`Remove option ${OPTION_LETTERS[index]}`}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
          </RadioGroup>

          {options.length < 4 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="mt-1 h-8 gap-1.5 text-xs text-muted-foreground hover:text-foreground"
              onClick={handleAddOption}
              disabled={pending}
            >
              <Plus className="size-3.5" />
              Add Option
            </Button>
          ) : null}
        </div>

        {/* Explanation */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            Explanation
          </label>
          <BasicMarkdownEditor
            key={`e-${savedQuestion.id}-${isEditing}`}
            value={explanation}
            onChange={setExplanation}
            placeholder="Explain why the correct answer is correct (optional)"
            disabled={pending}
            minHeight="60px"
          />
        </div>
      </div>

      {/* Footer actions */}
      <div className="border-t border-border px-5 py-3 flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleCancel}
          disabled={pending}
        >
          Cancel
        </Button>
        <Button
          type="button"
          size="sm"
          onClick={handleSave}
          disabled={pending}
        >
          {pending ? "Saving..." : "Save"}
        </Button>
      </div>
    </div>
  );
}

