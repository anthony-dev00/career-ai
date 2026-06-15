"use client";

import MicrophoneTester from "@/components/speech/new/MicrophoneTester";
import { CoachAlert } from "@/components/interview/canvas/CoachAlert";

type Props = {
  isMicReady: boolean;
  setIsMicReady: (ready: boolean) => void;
  coachTip: string | null;
};

export function Step2Microphone({
  isMicReady,
  setIsMicReady,
  coachTip,
}: Props) {
  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-lg border border-border bg-card p-4 shadow-sm">
        <MicrophoneTester
          isConfirmed={isMicReady}
          onSuccess={() => setIsMicReady(true)}
          onStatusChange={(status) => {
            if (status === "error") setIsMicReady(false);
          }}
        />
      </section>
      {coachTip && <CoachAlert>{coachTip}</CoachAlert>}
    </div>
  );
}
