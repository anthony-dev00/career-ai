"use client";

import { CheckCircle2 } from "lucide-react";
import { wizardTokens } from "@/components/wizard/tokens";
import type { CareerCluster } from "@/types/simulations/data";
import type { CoachWarmupPlan } from "@/types/coach";

type Step6ReadyToStartProps = {
  isCameraOn: boolean;
  isMicReady: boolean;
  selectedCluster: CareerCluster | "";
  selectedRole: string;
  warmupPlan: CoachWarmupPlan | null;
};

function RecapRow({ label, detail, done }: { label: string; detail: string; done: boolean }) {
  return (
    <li className="flex items-center gap-3 py-2">
      <span
        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
          done ? wizardTokens.stepBadgeDone : "bg-neutral-200 text-neutral-400"
        }`}
      >
        {done && <CheckCircle2 className="h-3.5 w-3.5" />}
      </span>
      <span className={`text-[13px] ${wizardTokens.textPrimary}`}>
        {label}
      </span>
      <span className={`ml-auto text-[12px] ${wizardTokens.textSecondary}`}>
        {detail}
      </span>
    </li>
  );
}

export function Step6ReadyToStart({
  isCameraOn,
  isMicReady,
  selectedCluster,
  selectedRole,
  warmupPlan,
}: Step6ReadyToStartProps) {
  return (
    <div
      className={`${wizardTokens.cardBg} ${wizardTokens.cardBorder} ${wizardTokens.cardRadius} ${wizardTokens.cardShadow} p-5`}
    >
      <h3 className={`mb-4 text-[16px] font-bold ${wizardTokens.textPrimary}`}>
        Session Recap
      </h3>
      <ul className="divide-y divide-neutral-100">
        <RecapRow
          label="Camera"
          detail={isCameraOn ? "On" : "Off"}
          done={isCameraOn}
        />
        <RecapRow
          label="Microphone"
          detail={isMicReady ? "Ready" : "Not tested"}
          done={isMicReady}
        />
        <RecapRow
          label="Role"
          detail={selectedCluster && selectedRole ? `${selectedCluster} · ${selectedRole}` : "Not set"}
          done={!!selectedCluster && !!selectedRole}
        />
        <RecapRow
          label="Script"
          detail={warmupPlan?.script ? "Ready" : "No script"}
          done={!!warmupPlan?.script}
        />
      </ul>
    </div>
  );
}
