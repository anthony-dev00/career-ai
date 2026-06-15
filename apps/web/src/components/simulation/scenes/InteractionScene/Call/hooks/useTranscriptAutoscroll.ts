import { useEffect, type RefObject } from "react";

import type { BudgetWarningEvent, HintEvent } from "@/types/interactions";

import type { ConversationMessage } from "../types";

interface UseTranscriptAutoscrollParams {
  messages: ConversationMessage[];
  hint: HintEvent | null;
  budgetWarning: BudgetWarningEvent | null;
  errorMessage: string | null;
  scrollViewportRef: RefObject<HTMLDivElement | null>;
}

export function useTranscriptAutoscroll({
  messages,
  hint,
  budgetWarning,
  errorMessage,
  scrollViewportRef,
}: UseTranscriptAutoscrollParams) {
  useEffect(() => {
    if (!scrollViewportRef.current) {
      return;
    }
    const viewport = scrollViewportRef.current;

    // Use a small timeout to ensure ReactMarkdown and other dynamic height
    // elements have finished rendering before we measure scrollHeight.
    const timeoutId = setTimeout(() => {
      viewport.scrollTo({
        top: viewport.scrollHeight,
        behavior: messages.length > 1 ? "smooth" : "auto",
      });
    }, 50);

    return () => clearTimeout(timeoutId);
  }, [messages, hint, budgetWarning, errorMessage, scrollViewportRef]);
}
