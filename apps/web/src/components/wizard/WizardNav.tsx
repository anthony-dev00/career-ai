"use client";

import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { wizardTokens } from "./tokens";


type Props = {
  nextLabel?: string;
  nextDisabled?: boolean;
  canBack?: boolean;
  onBack?: () => void;
  onNext?: () => void;
  isProcessing?: boolean;
};

export function WizardNav({
  nextLabel = "Next",
  nextDisabled = false,
  canBack = true,
  onBack,
  onNext,
  isProcessing = false,
}: Props) {
  const reduceMotion = useReducedMotion();

  return (
    <div className="flex w-full items-center gap-2 pt-1">
      {canBack && (
        <button
          type="button"
          onClick={onBack}
          className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-[13px] font-semibold ${wizardTokens.secondaryCta}`}
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </button>
      )}
      <motion.button
        type="button"
        onClick={onNext}
        disabled={nextDisabled || isProcessing}
        whileHover={reduceMotion || nextDisabled || isProcessing ? undefined : { y: -1 }}
        whileTap={reduceMotion || nextDisabled || isProcessing ? undefined : { scale: 0.98 }}
        className={`ml-auto inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-[13px] font-semibold ${wizardTokens.primaryCta} disabled:cursor-not-allowed disabled:opacity-50`}
      >
        {isProcessing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
        {isProcessing ? "Starting..." : nextLabel}
        {!isProcessing && <ArrowRight className="h-3.5 w-3.5" />}
      </motion.button>
    </div>
  );
}
