"use client";

import { type KeyboardEvent, type ReactNode, useCallback, useRef } from "react";
import { cn } from "@/lib/utils";

interface AssessmentOptionButtonProps {
  children: ReactNode;
  disabled?: boolean;
  index?: number;
  isSelected: boolean;
  label: string;
  onSelect: () => void;
  groupHasSelection?: boolean;
}

/**
 * Single option in an `AssessmentQuestionCard` radio group. Implements
 * the ARIA radio keyboard contract on top of a native `<button>`:
 *
 *   - Roving tabindex: only the selected option (or the first option
 *     when nothing is selected) is in the tab order.
 *   - ArrowDown / ArrowRight focus the next option, wrapping.
 *   - ArrowUp / ArrowLeft focus the previous option, wrapping.
 *   - Home / End jump to first / last.
 *   - Space / Enter activate (delegated to the native button).
 *
 * Kept as a native button (not Instructure RadioInput) to preserve the
 * exact ARIA keyboard contract above — Canvas color tokens applied via
 * Tailwind blue palette to match the rest of the migrated assessment
 * surface.
 */
export function AssessmentOptionButton({
  children,
  disabled = false,
  groupHasSelection = false,
  index = 0,
  isSelected,
  label,
  onSelect,
}: AssessmentOptionButtonProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);

  const focusByOffset = useCallback((offset: number) => {
    const current = buttonRef.current;
    if (!current) return;
    const group = current.closest('[role="radiogroup"]');
    if (!group) return;
    const radios = Array.from(
      group.querySelectorAll<HTMLButtonElement>('[role="radio"]:not([disabled])'),
    );
    if (radios.length === 0) return;
    const currentIndex = radios.indexOf(current);
    if (currentIndex === -1) return;
    const nextIndex = (currentIndex + offset + radios.length) % radios.length;
    radios[nextIndex]?.focus();
  }, []);

  const focusByPosition = useCallback((position: "first" | "last") => {
    const current = buttonRef.current;
    if (!current) return;
    const group = current.closest('[role="radiogroup"]');
    if (!group) return;
    const radios = group.querySelectorAll<HTMLButtonElement>(
      '[role="radio"]:not([disabled])',
    );
    if (radios.length === 0) return;
    const target = position === "first" ? radios[0] : radios[radios.length - 1];
    target?.focus();
  }, []);

  const handleKeyDown = useCallback(
    (event: KeyboardEvent<HTMLButtonElement>) => {
      switch (event.key) {
        case "ArrowDown":
        case "ArrowRight":
          event.preventDefault();
          focusByOffset(1);
          return;
        case "ArrowUp":
        case "ArrowLeft":
          event.preventDefault();
          focusByOffset(-1);
          return;
        case "Home":
          event.preventDefault();
          focusByPosition("first");
          return;
        case "End":
          event.preventDefault();
          focusByPosition("last");
          return;
        default:
          return;
      }
    },
    [focusByOffset, focusByPosition],
  );

  const isTabStop = isSelected || (!groupHasSelection && index === 0);

  return (
    <button
      ref={buttonRef}
      type="button"
      role="radio"
      aria-checked={isSelected}
      tabIndex={isTabStop ? 0 : -1}
      disabled={disabled}
      onClick={onSelect}
      onKeyDown={handleKeyDown}
      className={cn(
        "group flex w-full items-start gap-3 rounded-md border p-4 text-left transition",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2",
        isSelected
          ? "border-blue-600 bg-blue-50 ring-2 ring-blue-200"
          : "border-neutral-200 bg-white hover:border-blue-400 hover:bg-neutral-50",
        disabled && "cursor-not-allowed opacity-70",
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-semibold",
          isSelected
            ? "border-blue-600 bg-blue-600 text-white"
            : "border-neutral-300 bg-white text-neutral-500 group-hover:border-blue-400 group-hover:text-blue-700",
        )}
        aria-hidden
      >
        {label}
      </span>
      <span className="min-w-0 flex-1 text-sm leading-6 text-neutral-800">
        {children}
      </span>
    </button>
  );
}
