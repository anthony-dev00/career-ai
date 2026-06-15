"use client";

import { useState } from "react";
import { Star, CheckCircle2, Loader2 } from "lucide-react";
import { Button, TextArea } from "@instructure/ui";
import { cn } from "@/lib/utils";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface FeedbackPayload {
  rating: number;
  strengths: string;
  areasForImprovement: string;
  suggestions: string;
}

interface FeedbackFormProps {
  /** Called when the student submits feedback */
  onSubmit: (payload: FeedbackPayload) => Promise<void>;
  /** Pre-fill when editing an already-submitted feedback */
  initialValues?: Partial<FeedbackPayload>;
  disabled?: boolean;
}

// ---------------------------------------------------------------------------
// Star Rating
// ---------------------------------------------------------------------------

function StarRating({
  value,
  onChange,
  disabled,
}: {
  value: number;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  const [hovered, setHovered] = useState(0);

  const labels = ["", "Needs work", "Below average", "Average", "Good", "Excellent"];

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            disabled={disabled}
            onClick={() => onChange(star)}
            onMouseEnter={() => !disabled && setHovered(star)}
            onMouseLeave={() => setHovered(0)}
            className={cn(
              "rounded transition-transform focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              !disabled && "hover:scale-110 cursor-pointer",
              disabled && "cursor-default",
            )}
            aria-label={`Rate ${star} out of 5`}
          >
            <Star
              className={cn(
                "h-7 w-7 transition-colors",
                (hovered || value) >= star
                  ? "fill-amber-400 text-amber-400"
                  : "fill-muted text-muted-foreground/40",
              )}
            />
          </button>
        ))}
        {(hovered || value) > 0 && (
          <span className="ml-2 text-sm text-muted-foreground">
            {labels[hovered || value]}
          </span>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// FeedbackForm
// ---------------------------------------------------------------------------

export function FeedbackForm({ onSubmit, initialValues, disabled }: FeedbackFormProps) {
  const [rating, setRating] = useState(initialValues?.rating ?? 0);
  const [strengths, setStrengths] = useState(initialValues?.strengths ?? "");
  const [areasForImprovement, setAreasForImprovement] = useState(
    initialValues?.areasForImprovement ?? "",
  );
  const [suggestions, setSuggestions] = useState(initialValues?.suggestions ?? "");
  const [submitting, setSubmitting] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  const isValid =
    rating > 0 &&
    strengths.trim().length > 0 &&
    areasForImprovement.trim().length > 0;

  async function handleSubmit() {
    if (!isValid || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit({ rating, strengths, areasForImprovement, suggestions });
      setConfirmed(true);
    } finally {
      setSubmitting(false);
    }
  }

  if (confirmed) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-6 py-8 text-center dark:border-emerald-900/40 dark:bg-emerald-950/20">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-900/40">
          <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
        </div>
        <div>
          <p className="text-sm font-semibold text-emerald-800 dark:text-emerald-300">
            Feedback submitted!
          </p>
          <p className="mt-0.5 text-xs text-emerald-700/70 dark:text-emerald-400/70">
            Your partner will see your feedback once they submit theirs.
          </p>
        </div>
      </div>
    );
  }

  const inputsDisabled = disabled || submitting;

  return (
    <div className="space-y-5">
      {/* Overall rating */}
      <div className="space-y-2">
        <span className="text-sm font-medium">
          Overall rating <span className="text-destructive">*</span>
        </span>
        <StarRating value={rating} onChange={setRating} disabled={disabled} />
      </div>

      {/* Strengths */}
      <div className="space-y-2">
        <TextArea
          label={
            <>
              Strengths <span className="text-destructive">*</span>
            </>
          }
          placeholder="e.g. Clear goal-setting, thorough research, strong self-awareness..."
          value={strengths}
          onChange={(e) => setStrengths(e.target.value)}
          disabled={inputsDisabled}
          messages={[
            {
              type: "hint",
              text: "What did your partner do especially well?",
            },
          ]}
          resize="none"
          height="5rem"
        />
      </div>

      {/* Areas for improvement */}
      <div className="space-y-2">
        <TextArea
          label={
            <>
              Areas for improvement <span className="text-destructive">*</span>
            </>
          }
          placeholder="e.g. Could include more specific action items, dates on milestones..."
          value={areasForImprovement}
          onChange={(e) => setAreasForImprovement(e.target.value)}
          disabled={inputsDisabled}
          messages={[
            {
              type: "hint",
              text: "What could be developed or refined further?",
            },
          ]}
          resize="none"
          height="5rem"
        />
      </div>

      {/* Suggestions */}
      <div className="space-y-2">
        <TextArea
          label={
            <>
              Specific suggestions{" "}
              <span className="text-xs font-normal text-muted-foreground">
                (optional)
              </span>
            </>
          }
          placeholder="e.g. Try researching salary ranges on the O*NET site, consider adding a backup plan..."
          value={suggestions}
          onChange={(e) => setSuggestions(e.target.value)}
          disabled={inputsDisabled}
          messages={[
            {
              type: "hint",
              text: "Any concrete next steps or resources you'd recommend?",
            },
          ]}
          resize="none"
          height="4rem"
        />
      </div>

      <Button
        color="primary"
        display="block"
        onClick={handleSubmit}
        interaction={!isValid || submitting || disabled ? "disabled" : "enabled"}
        renderIcon={
          submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : undefined
        }
      >
        {submitting ? "Submitting…" : "Submit feedback"}
      </Button>

      {!isValid && (
        <p className="text-center text-xs text-muted-foreground">
          Rating, strengths, and areas for improvement are required.
        </p>
      )}
    </div>
  );
}
