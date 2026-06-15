import React, { useEffect, useState } from "react";
import Image from "next/image";
import { Volume2 } from "lucide-react";
import { motion, type Variants } from "framer-motion";
import { IconButton, Pill, Tooltip } from "@instructure/ui";

export interface ChoiceOption {
  id: string;
  label: string;
  image?: string;
}

export interface ChoiceProps {
  question: string;
  options: ChoiceOption[];
  mode?: "single" | "multi";
  allowUnsure?: boolean;
  selectedIds?: string[];
  onSelect?: (selectedIds: string[]) => void;
  onSpeak?: (text: string) => void;
  locked?: boolean;
  evaluation?: {
    isCorrect?: boolean;
    correctOptions?: string[];
    selectedOptionIds?: string[];
  } | null;
  "data-id"?: string;
}

function normalizeImageSrc(value: string | null | undefined): string | null {
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed.length) {
    return null;
  }
  if (trimmed.startsWith("/")) {
    return trimmed;
  }
  if (trimmed.startsWith("data:image/")) {
    return trimmed;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
  } catch {
    // Ignore invalid image URLs and render option without image.
  }
  return null;
}

function shuffleOptions<T>(entries: T[]): T[] {
  const copy = [...entries];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const Choice: React.FC<ChoiceProps> = ({
  question,
  options,
  mode = "single",
  selectedIds = [],
  onSelect,
  onSpeak,
  locked = false,
  evaluation = null,
  "data-id": dataId,
}) => {
  const [selected, setSelected] = useState<string[]>(selectedIds);
  const [shuffledOptions, setShuffledOptions] = useState<ChoiceOption[]>(() =>
    shuffleOptions(options),
  );
  useEffect(() => {
    setShuffledOptions((prev) => {
      const previousIds = prev.map((option) => option.id);
      const incomingIds = options.map((option) => option.id);
      const sameChoiceSet =
        previousIds.length === incomingIds.length &&
        previousIds.every((id) => incomingIds.includes(id));
      if (!sameChoiceSet) {
        return shuffleOptions(options);
      }
      // Preserve existing ordering but sync updated option content.
      return prev.map(
        (option) =>
          options.find((incoming) => incoming.id === option.id) ?? option,
      );
    });
  }, [options]);

  useEffect(() => {
    setSelected(selectedIds);
  }, [selectedIds]);

  const showEvaluationBadge =
    evaluation && typeof evaluation.isCorrect === "boolean";
  const showCorrectionState = Boolean(evaluation);
  const isCorrectOption = (optionId: string) =>
    evaluation?.correctOptions?.includes(optionId) ?? false;

  const handleOptionClick = (optionId: string) => {
    if (locked) {
      return;
    }
    let newSelected: string[];
    if (mode === "single") {
      newSelected = [optionId];
    } else {
      if (selected.includes(optionId)) {
        newSelected = selected.filter((id) => id !== optionId);
      } else {
        newSelected = [...selected, optionId];
      }
    }
    setSelected(newSelected);
    onSelect?.(newSelected);
  };
  const isSelected = (optionId: string) => selected.includes(optionId);
  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: { staggerChildren: 0.05 },
    },
  };
  const itemVariants: Variants = {
    hidden: { opacity: 0, y: 10 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.3, ease: "easeOut" },
    },
  };
  return (
    <div
      data-id={dataId}
      className="flex w-full flex-col bg-white p-6 min-h-[420px] sm:min-h-[480px]"
    >
      <motion.div
        className="shrink-0 pb-6"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: 0.4 }}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-3">
            <h2 className="text-xl font-semibold text-slate-900 leading-tight whitespace-pre-wrap break-words">
              {question}
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              {showEvaluationBadge ? (
                <Pill color={evaluation?.isCorrect ? "success" : "danger"}>
                  {evaluation?.isCorrect ? "Correct" : "Needs review"}
                </Pill>
              ) : null}
            </div>
          </div>
          {onSpeak ? (
            <Tooltip renderTip="Read the question aloud" placement="bottom">
              <IconButton
                onClick={() => onSpeak(question)}
                screenReaderLabel="Play question"
                color="secondary"
                shape="circle"
                size="medium"
                withBackground={false}
              >
                <Volume2 className="size-4" aria-hidden />
              </IconButton>
            </Tooltip>
          ) : null}
        </div>
        <p className="mt-2 text-xs font-medium uppercase tracking-wider text-slate-400">
          {mode === "multi" ? "Select all that apply" : "Select one option"}
        </p>
      </motion.div>
      <div className="relative mt-2 w-full">
        <motion.div
          role={mode === "multi" ? "group" : "radiogroup"}
          aria-label={question}
          aria-required="true"
          className="grid w-full grid-cols-1 auto-rows-max gap-3 pb-6"
          variants={containerVariants}
          initial="hidden"
          animate="visible"
        >
          {shuffledOptions.map((option, index) => {
            const letter = String.fromCharCode(65 + index); // A, B, C, D...
            const imageSrc = normalizeImageSrc(option.image);
            const optionIsSelected = isSelected(option.id);
            const showCorrectTone =
              showCorrectionState && isCorrectOption(option.id);
            const showIncorrectTone =
              showCorrectionState && optionIsSelected && !showCorrectTone;
            // Canvas LMS quiz palette: brand blue for selection, success
            // green for correct, danger red for wrong, neutral grey otherwise.
            const correctionClass = (() => {
              if (!showCorrectionState) {
                return optionIsSelected
                  ? "border-[#0056D2] bg-[#EDF5FC] ring-1 ring-[#0056D2]"
                  : "border-[#E8EAEC] bg-white hover:border-[#9CC5E6] hover:bg-[#F8F9FA]";
              }
              if (isCorrectOption(option.id)) {
                return "border-[#0B7B3E] bg-[#E4F2E8] ring-2 ring-[#0B7B3E]";
              }
              if (optionIsSelected) {
                return "border-[#C7000A] bg-[#FCE4E5] ring-2 ring-[#C7000A]";
              }
              return "border-[#E8EAEC] bg-[#F8F9FA] opacity-70";
            })();
            const labelToneClass = showCorrectTone
              ? "text-[#0B7B3E] font-semibold"
              : showIncorrectTone
                ? "text-[#A8323F] font-semibold"
                : "text-[#2D3B45]";
            return (
              <motion.div
                key={option.id}
                variants={itemVariants}
              >
                {/* Outer element is a div with role=radio/checkbox (not a
                    <button>) so the speaker IconButton — which itself is a
                    <button> — can be nested inside without producing the
                    invalid "<button> inside <button>" HTML that triggers a
                    React hydration error. We hand-roll the keyboard
                    semantics: Space and Enter both toggle. */}
                <div
                  role={mode === "multi" ? "checkbox" : "radio"}
                  aria-checked={optionIsSelected}
                  aria-disabled={locked || undefined}
                  tabIndex={locked ? -1 : 0}
                  onClick={() => {
                    if (locked) return;
                    handleOptionClick(option.id);
                  }}
                  onKeyDown={(event) => {
                    if (locked) return;
                    if (event.key === " " || event.key === "Enter") {
                      event.preventDefault();
                      handleOptionClick(option.id);
                    }
                  }}
                  className={`group relative flex w-full overflow-hidden rounded-md border text-left transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0056D2] focus-visible:ring-offset-2 ${
                    locked ? "cursor-not-allowed opacity-80" : "cursor-pointer"
                  } ${correctionClass}`}
                >
                  <div className="flex flex-1 items-center gap-4 p-4">
                    <div
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-xs font-bold transition-colors ${
                        optionIsSelected
                          ? showCorrectTone
                            ? "border-[#0B7B3E] bg-[#0B7B3E] text-white"
                            : showIncorrectTone
                              ? "border-[#C7000A] bg-[#C7000A] text-white"
                              : "border-[#0056D2] bg-[#0056D2] text-white"
                          : "border-[#C7CDD1] bg-[#F8F9FA] text-[#6B7780]"
                      }`}
                    >
                      {letter}
                    </div>
                    {imageSrc ? (
                      <div className="size-14 sm:size-16 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-50">
                        <Image
                          src={imageSrc}
                          alt={option.label}
                          width={128}
                          height={128}
                          className="h-full w-full object-cover"
                        />
                      </div>
                    ) : null}
                    <div className="flex flex-1 flex-col gap-1">
                      <span
                        className={`text-base sm:text-lg leading-snug ${labelToneClass}`}
                      >
                        {option.label}
                      </span>
                    </div>
                    <div
                      className="flex shrink-0 items-center gap-2"
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      {onSpeak ? (
                        <Tooltip
                          renderTip={`Read "${option.label}" aloud`}
                          placement="start"
                        >
                          <IconButton
                            onClick={() => onSpeak(option.label)}
                            screenReaderLabel={`Play ${option.label}`}
                            color="secondary"
                            shape="circle"
                            size="small"
                            withBackground={false}
                          >
                            <Volume2 className="size-3.5" aria-hidden />
                          </IconButton>
                        </Tooltip>
                      ) : null}
                    </div>
                  </div>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      </div>
    </div>
  );
};
