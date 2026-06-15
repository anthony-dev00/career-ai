"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { User } from "lucide-react";

interface ActiveVideoFeedProps {
  className?: string;
  isMirrored?: boolean;
  onCameraError?: (error: string | null) => void;
}

export default function ActiveVideoFeed({
  className,
  isMirrored = true,
  onCameraError,
}: ActiveVideoFeedProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);

  const onCameraErrorRef = useRef(onCameraError);
  useLayoutEffect(() => { onCameraErrorRef.current = onCameraError; });

  useEffect(() => {
    let mounted = true;

    async function enableVideo() {
      try {
        const mediaStream = await navigator.mediaDevices.getUserMedia({
          video: {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            facingMode: "user",
          },
          audio: false, // Audio is handled separately for recording
        });

        if (mounted) {
          streamRef.current = mediaStream;
          if (videoRef.current) {
            videoRef.current.srcObject = mediaStream;
          }
          onCameraErrorRef.current?.(null);
        }
      } catch {
        if (mounted) {
          const msg = "Unable to access camera.";
          setError(msg);
          onCameraErrorRef.current?.(msg);
        }
      }
    }

    enableVideo();

    return () => {
      mounted = false;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  return (
    <div
      className={cn(
        "relative overflow-hidden bg-slate-900 rounded-2xl",
        className,
      )}
    >
      {error ? (
        <div className="flex h-full w-full items-center justify-center text-slate-400 flex-col gap-2">
          <User className="h-12 w-12 opacity-50" />
          <p>{error}</p>
        </div>
      ) : (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={cn(
            "h-full w-full object-cover",
            isMirrored && "scale-x-[-1]",
          )}
        />
      )}
    </div>
  );
}
