"use client";

import { Camera, VideoOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import ActiveVideoFeed from "@/components/speech/session/ActiveVideoFeed";
import { CoachAlert } from "@/components/interview/canvas/CoachAlert";
import type { InterviewCameraChooserState } from "@/components/interview/InterviewCameraChooser";

type Props = {
  cameraSetup: InterviewCameraChooserState;
  setCameraSetup: (
    updater: (prev: InterviewCameraChooserState) => InterviewCameraChooserState,
  ) => void;
  coachTip: string | null;
};

export function Step1Camera({ cameraSetup, setCameraSetup, coachTip }: Props) {
  const isCameraOn = cameraSetup.previewActive;

  return (
    <div className="flex flex-col gap-4">
      <section className="rounded-lg border border-border bg-card p-4 shadow-sm">
        {isCameraOn ? (
          <>
            <div className="relative aspect-video w-full overflow-hidden rounded-[8px] bg-[#111827]">
              <ActiveVideoFeed
                className="h-full w-full object-cover"
                onCameraError={(err) => {
                  if (err)
                    setCameraSetup((prev) => ({
                      ...prev,
                      previewActive: false,
                    }));
                }}
              />
              <div className="absolute bottom-3 left-3 flex items-center gap-1.5 rounded-full bg-red-500 px-3 py-1 text-[11px] font-bold text-white shadow-sm">
                <span className="size-2 animate-pulse rounded-full bg-white" />
                REC
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              className="mt-4 w-full gap-2 text-red-600 hover:text-red-700"
              onClick={() =>
                setCameraSetup((prev) => ({ ...prev, previewActive: false }))
              }
            >
              <VideoOff className="size-4" aria-hidden="true" />
              Stop Camera
            </Button>
          </>
        ) : (
          <div className="flex flex-col items-center gap-3 py-6">
            <div className="flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
              <Camera className="size-5" aria-hidden="true" />
            </div>
            <p className="text-[13px] text-muted-foreground">
              Camera preview required before continuing.
            </p>
            <Button
              type="button"
              onClick={() =>
                setCameraSetup((prev) => ({ ...prev, previewActive: true }))
              }
              className="gap-2"
            >
              <Camera className="size-4" aria-hidden="true" />
              Open Camera
            </Button>
          </div>
        )}
      </section>
      {coachTip && <CoachAlert>{coachTip}</CoachAlert>}
    </div>
  );
}
