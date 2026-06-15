"use client";

import { useState } from "react";
import { Loader2, Eye, RefreshCw } from "lucide-react";
import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { wizardTokens } from "@/components/wizard/tokens";
import type { CoachWarmupPlan } from "@/types/coach";

type Step5WarmupScriptProps = {
  warmupPlan: CoachWarmupPlan | null;
  isGeneratingScript: boolean;
  generationError: string | null;
  onGenerate: () => void;
};

export function Step5WarmupScript({
  warmupPlan,
  isGeneratingScript,
  generationError,
  onGenerate,
}: Step5WarmupScriptProps) {
  const [isScriptModalOpen, setIsScriptModalOpen] = useState(false);

  const hasScript = warmupPlan && warmupPlan.script.trim().length > 0;
  const isStreaming = isGeneratingScript && warmupPlan && !warmupPlan.script.includes("\n\n");

  return (
    <div className="space-y-4">
      {/* Top white card with pro-tip */}
      <div
        className={`${wizardTokens.cardBg} ${wizardTokens.cardBorder} ${wizardTokens.cardRadius} ${wizardTokens.cardShadow} p-4`}
      >
        <h3 className={`mb-1 text-[14px] font-bold ${wizardTokens.textPrimary}`}>
          Optional warmup script
        </h3>
        <p className={`text-[13px] leading-relaxed ${wizardTokens.textSecondary}`}>
          Generate a short warmup script to read during your session. You can skip
          this step and still get full coaching.
        </p>
      </div>

      {/* Generate button */}
      <button
        type="button"
        onClick={onGenerate}
        disabled={isGeneratingScript}
        className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[13px] font-semibold ${wizardTokens.primaryCta} disabled:cursor-not-allowed disabled:opacity-50`}
      >
        {isGeneratingScript ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Streaming&hellip;
          </>
        ) : (
          "Generate Script"
        )}
      </button>

      {/* Live typewriter region */}
      {warmupPlan && warmupPlan.script.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className={`bg-neutral-50 ${wizardTokens.cardBorder} ${wizardTokens.cardRadius} p-4`}
        >
          {isStreaming ? (
            <div className="space-y-1">
              <p className={`text-[11px] font-bold uppercase tracking-[0.06em] ${wizardTokens.textSecondary}`}>
                Generating&hellip;
              </p>
              <p className={`whitespace-pre-wrap font-mono text-[13px] leading-relaxed ${wizardTokens.textPrimary}`}>
                {warmupPlan.script}
              </p>
            </div>
          ) : (
            <div className="prose prose-neutral max-w-none text-[14px] leading-relaxed">
              <ReactMarkdown>{warmupPlan.script}</ReactMarkdown>
            </div>
          )}
        </motion.div>
      )}

      {/* View Full Script + Regenerate */}
      {hasScript && !isGeneratingScript && (
        <div className="flex items-center gap-3">
          <Dialog open={isScriptModalOpen} onOpenChange={setIsScriptModalOpen}>
            <DialogTrigger asChild>
              <button
                type="button"
                className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold ${wizardTokens.secondaryCta}`}
              >
                <Eye className="h-4 w-4" />
                View Full Script
              </button>
            </DialogTrigger>
            <DialogContent className="max-h-[80vh] max-w-2xl overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Practice Script</DialogTitle>
                <DialogDescription>
                  Read this script aloud during your session.
                </DialogDescription>
              </DialogHeader>
              <div className="mt-4 rounded-lg border border-slate-100 bg-slate-50 p-6 font-serif text-lg leading-relaxed text-slate-700">
                <ReactMarkdown>{warmupPlan.script}</ReactMarkdown>
              </div>
            </DialogContent>
          </Dialog>

          <button
            type="button"
            onClick={onGenerate}
            disabled={isGeneratingScript}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold ${wizardTokens.secondaryCta}`}
          >
            <RefreshCw className="h-4 w-4" />
            Regenerate
          </button>
        </div>
      )}

      {/* Generation error */}
      {generationError && (
        <p className="text-center text-[12px] text-rose-600">{generationError}</p>
      )}
    </div>
  );
}
