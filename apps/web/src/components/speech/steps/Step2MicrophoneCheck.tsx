"use client";

import { Headset } from "lucide-react";

import MicrophoneTester from "@/components/speech/new/MicrophoneTester";
import { wizardTokens } from "@/components/wizard/tokens";
import { cn } from "@/lib/utils";

const WAVEFORM_BAR_COUNT = 18;

function AudioLevelMeter({ isActive }: { isActive: boolean }) {
  return (
    <div className="flex h-12 items-center justify-center gap-1.5 rounded-lg px-4">
      {Array.from({ length: WAVEFORM_BAR_COUNT }).map((_, index) => (
        <div
          key={index}
          className={cn(
            "h-3 w-2.5 rounded-md transition-colors duration-300",
            isActive ? "bg-[var(--color-gold-primary)]" : "bg-neutral-200",
          )}
          style={{ transitionDelay: isActive ? `${index * 30}ms` : "0ms" }}
        />
      ))}
    </div>
  );
}

type Step2MicrophoneCheckProps = {
  isMicReady: boolean;
  isMicTesting: boolean;
  setIsMicReady: (v: boolean) => void;
  setIsMicTesting: (v: boolean) => void;
};

export function Step2MicrophoneCheck({
  isMicReady,
  isMicTesting,
  setIsMicReady,
  setIsMicTesting,
}: Step2MicrophoneCheckProps) {
  return (
    <div
      className={`${wizardTokens.cardBg} ${wizardTokens.cardBorder} ${wizardTokens.cardRadius} ${wizardTokens.cardShadow} p-4`}
    >
      <div className="mb-3 flex items-center gap-2">
        <div
          className={`flex h-8 w-8 items-center justify-center rounded-full ${wizardTokens.stepBadgeActive}`}
        >
          <Headset className="h-3.5 w-3.5" />
        </div>
        <div>
          <h3
            className={`text-[14px] font-bold leading-tight ${wizardTokens.textPrimary}`}
          >
            Microphone Check
          </h3>
          <p className={`text-[11px] ${wizardTokens.textSecondary}`}>
            Test your audio so your words are captured clearly
          </p>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {!isMicReady && !isMicTesting && <AudioLevelMeter isActive={false} />}
        {isMicTesting && !isMicReady && <AudioLevelMeter isActive={true} />}
        <MicrophoneTester
          isConfirmed={isMicReady}
          onSuccess={() => {
            setIsMicReady(true);
            setIsMicTesting(false);
          }}
          onStatusChange={(status) => {
            if (status === "testing") {
              setIsMicReady(false);
              setIsMicTesting(true);
            } else if (status === "error") {
              setIsMicReady(false);
              setIsMicTesting(false);
            } else if (status === "idle") {
              setIsMicTesting(false);
            }
          }}
        />
      </div>
    </div>
  );
}
