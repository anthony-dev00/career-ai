"use client";

import { motion, useReducedMotion } from "framer-motion";
import Image from "next/image";
import { ArrowRight, Check, CameraOff, Loader2 } from "lucide-react";

import { wizardTokens } from "@/components/wizard/tokens";
import { cn } from "@/lib/utils";

const JAMIL_NAME = "Jamil Thorne";

type RecapItem = {
  label: string;
  value: string;
  status: "done" | "skipped";
};

type Props = {
  cameraOn: boolean;
  cameraWaived: boolean;
  micReady: boolean;
  selectedCluster: string;
  selectedRole: string;
  loading: boolean;
  onStart: () => void;
};

export function Step5ReadyToStart({
  cameraOn,
  cameraWaived: _cameraWaived,
  micReady,
  selectedCluster,
  selectedRole,
  loading,
  onStart,
}: Props) {
  const reduceMotion = useReducedMotion();

  const items: RecapItem[] = [
    {
      label: "Camera",
      value: cameraOn ? "Enabled" : "Skipped",
      status: cameraOn ? "done" : "skipped",
    },
    {
      label: "Microphone",
      value: "Verified",
      status: micReady ? "done" : "skipped",
    },
    {
      label: "Role",
      value: selectedCluster && selectedRole
        ? `${selectedCluster} · ${selectedRole}`
        : "Not set",
      status: selectedCluster && selectedRole ? "done" : "skipped",
    },
  ];

  return (
    <div
      className={`${wizardTokens.cardBg} ${wizardTokens.cardBorder} ${wizardTokens.cardRadius} ${wizardTokens.cardShadow} p-4`}
    >
      {/* Jamil mini avatar + name */}
      <div className="mb-4 flex items-center gap-3">
        <Image
          src="/images/about/jamil-thorne.png"
          alt={JAMIL_NAME}
          width={36}
          height={36}
          className={`h-9 w-9 rounded-full border-2 ${wizardTokens.goldBorderSubtle} object-cover`}
        />
        <div>
          <p className={`text-[14px] font-bold leading-tight ${wizardTokens.textPrimary}`}>
            {JAMIL_NAME}
          </p>
          <p className={`text-[11px] ${wizardTokens.textSecondary}`}>
            Ready to begin your interview
          </p>
        </div>
      </div>

      {/* Recap checklist */}
      <ul className="mb-4 flex flex-col gap-2">
        {items.map((item, i) => (
          <li
            key={item.label}
            className={`flex items-center gap-2.5 rounded-md px-3 py-2 ${wizardTokens.cardBorder}`}
          >
            <motion.span
              initial={reduceMotion ? false : { scale: 0 }}
              animate={{ scale: 1 }}
              transition={
                reduceMotion
                  ? { duration: 0 }
                  : { duration: 0.25, delay: i * 0.1 }
              }
              className={cn(
                "flex h-4.5 w-4.5 shrink-0 items-center justify-center rounded-full",
                item.status === "done"
                  ? `${wizardTokens.stepBadgeDone}`
                  : "bg-neutral-200 text-neutral-500",
              )}
            >
              {item.status === "done" ? (
                <Check className="h-2.5 w-2.5" />
              ) : (
                <CameraOff className="h-2.5 w-2.5" />
              )}
            </motion.span>
            <div className="min-w-0 flex-1">
              <span className={`text-[12px] font-semibold ${wizardTokens.textPrimary}`}>
                {item.label}
              </span>
              <span className={`mx-1 text-[12px] ${wizardTokens.textHint}`}>
                &middot;
              </span>
              <span className={`text-[12px] ${wizardTokens.textSecondary}`}>
                {item.value}
              </span>
            </div>
          </li>
        ))}
      </ul>

      {/* Begin Interview CTA */}
      <button
        type="button"
        onClick={onStart}
        disabled={loading}
        aria-busy={loading}
        className={cn(
          "flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-[13px] font-semibold transition-opacity",
          wizardTokens.primaryCta,
          loading && "cursor-not-allowed opacity-70",
        )}
      >
        {loading ? (
          <>
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Starting...
          </>
        ) : (
          <>
            Begin Interview
            <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>
    </div>
  );
}
