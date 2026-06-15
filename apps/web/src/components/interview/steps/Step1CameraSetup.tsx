"use client";

import { Camera, VideoOff } from "lucide-react";

import { Button } from "@/components/ui/button";
import ActiveVideoFeed from "@/components/speech/session/ActiveVideoFeed";
import { type InterviewCameraChooserState } from "@/components/interview/InterviewCameraChooser";
import { wizardTokens } from "@/components/wizard/tokens";

type Props = {
  cameraSetup: InterviewCameraChooserState;
  setCameraSetup: React.Dispatch<
    React.SetStateAction<InterviewCameraChooserState>
  >;
};

export function Step1CameraSetup({ cameraSetup, setCameraSetup }: Props) {
  const isCameraOn = cameraSetup.previewActive;

  return (
    <div
      className={`${wizardTokens.cardBg} ${wizardTokens.cardBorder} ${wizardTokens.cardRadius} ${wizardTokens.cardShadow} p-4`}
    >
      <div className="mb-3 flex items-center gap-2">
        <div
          className={`flex h-8 w-8 items-center justify-center rounded-full ${wizardTokens.stepBadgeActive}`}
        >
          <Camera className="h-3.5 w-3.5" />
        </div>
        <div>
          <h3
            className={`text-[14px] font-bold leading-tight ${wizardTokens.textPrimary}`}
          >
            Camera Setup
          </h3>
          <p className={`text-[11px] ${wizardTokens.textSecondary}`}>
            Enable video so our AI Coach can see you
          </p>
        </div>
      </div>

      {isCameraOn ? (
        <div className="group relative aspect-video w-full overflow-hidden rounded-xl bg-neutral-900">
          <ActiveVideoFeed
            className="h-full w-full object-cover"
            onCameraError={(err) => {
              if (err)
                setCameraSetup((prev) => ({ ...prev, previewActive: false }));
            }}
          />
          <div className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-red-500 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-sm">
            <div className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
            REC
          </div>
        </div>
      ) : (
        <div className="flex aspect-video w-full flex-col items-center justify-center rounded-xl border border-dashed border-neutral-200 bg-neutral-50">
          <div
            className={`mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-neutral-100 ${wizardTokens.textHint}`}
          >
            <Camera className="h-6 w-6" />
          </div>
          <p className={`mb-4 text-[13px] ${wizardTokens.textSecondary}`}>
            Camera preview required before continuing
          </p>
          <Button
            onClick={() =>
              setCameraSetup((prev) => ({ ...prev, previewActive: true }))
            }
            className={`h-10 rounded-lg px-5 text-[13px] font-semibold ${wizardTokens.primaryCta}`}
          >
            <Camera className="mr-1.5 h-4 w-4" />
            Open Camera
          </Button>
        </div>
      )}

      {isCameraOn && (
        <Button
          variant="outline"
          className="mt-3 h-9 rounded-lg border-red-200 bg-white text-[13px] font-semibold text-red-600 hover:bg-red-50 hover:text-red-700"
          onClick={() =>
            setCameraSetup((prev) => ({ ...prev, previewActive: false }))
          }
        >
          <VideoOff className="mr-1.5 h-3.5 w-3.5" />
          Stop Camera
        </Button>
      )}
    </div>
  );
}
