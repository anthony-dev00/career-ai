"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CameraOff,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Video,
  VideoOff,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type CameraPermissionState = PermissionState | "unknown" | "unsupported";

type CameraDiagnosticKind =
  | "api_unsupported"
  | "insecure_context"
  | "permission_denied"
  | "permission_blocked"
  | "camera_not_found"
  | "camera_in_use"
  | "constraints_not_supported"
  | "document_inactive"
  | "aborted"
  | "unknown";

type CameraDiagnostic = {
  kind: CameraDiagnosticKind;
  title: string;
  message: string;
  exactError?: string;
  hints: string[];
};

export type InterviewCameraChooserState = {
  previewActive: boolean;
  allowProceedWithoutCamera: boolean;
  noCameraDetected: boolean;
  permissionState: CameraPermissionState;
  deviceCount: number;
  selectedDeviceId?: string;
  diagnostic?: CameraDiagnostic | null;
};

type InterviewCameraChooserProps = {
  className?: string;
  onStateChange?: (state: InterviewCameraChooserState) => void;
};

type CameraStatus = "idle" | "checking" | "requesting" | "previewing" | "error";

function getErrorName(error: unknown): string | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    typeof (error as { name?: unknown }).name === "string"
  ) {
    return (error as { name: string }).name;
  }
  return undefined;
}

function getErrorMessage(error: unknown): string | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "message" in error &&
    typeof (error as { message?: unknown }).message === "string"
  ) {
    return (error as { message: string }).message;
  }
  if (typeof error === "string") return error;
  return undefined;
}

function buildCameraDiagnostic(args: {
  error?: unknown;
  permissionState: CameraPermissionState;
  noCameraDetected: boolean;
}): CameraDiagnostic {
  const { error, permissionState, noCameraDetected } = args;
  const isSecure =
    typeof window !== "undefined" ? window.isSecureContext : false;
  const errorName = getErrorName(error);
  const errorMessage = getErrorMessage(error);
  const exactError =
    [errorName, errorMessage].filter(Boolean).join(": ") || undefined;

  if (!isSecure) {
    return {
      kind: "insecure_context",
      title: "Camera access requires a secure page",
      message:
        "This page is not running in a secure environment. Check if the site is running on HTTPS.",
      exactError,
      hints: [
        "Open the site over HTTPS.",
        "If you are using a preview URL, make sure it is https://.",
      ],
    };
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    return {
      kind: "api_unsupported",
      title: "Browser camera APIs are unavailable",
      message:
        "Your browser does not support camera access, so camera preview cannot start.",
      exactError,
      hints: [
        "Try the latest Chrome, Edge, Safari, or Firefox.",
        "Make sure camera access is not disabled by enterprise policy or browser extensions.",
      ],
    };
  }

  if (
    noCameraDetected ||
    errorName === "NotFoundError" ||
    errorName === "DevicesNotFoundError"
  ) {
    return {
      kind: "camera_not_found",
      title: "No camera detected",
      message:
        "The browser could not find a video input device on this system.",
      exactError,
      hints: [
        "Plug in a webcam and click Refresh devices.",
        "Check OS privacy/device settings to confirm the camera is enabled.",
        "If this device truly has no camera, explicitly allow proceeding without video below.",
      ],
    };
  }

  if (errorName === "NotAllowedError" || errorName === "SecurityError") {
    const blocked = permissionState === "denied";
    return {
      kind: blocked ? "permission_blocked" : "permission_denied",
      title: blocked
        ? "Camera permission is blocked"
        : "Camera permission was denied",
      message: blocked
        ? "This site is blocked from using the camera."
        : "Browser or system permission prevented camera access.",
      exactError,
      hints: [
        "Click the camera icon in the browser address bar and choose Allow, then retry.",
        "If blocked at OS level, enable camera access for your browser in system privacy settings.",
        "Reload the page after changing permissions.",
      ],
    };
  }

  if (errorName === "NotReadableError" || errorName === "TrackStartError") {
    return {
      kind: "camera_in_use",
      title: "Camera is busy or unreadable",
      message:
        "The camera exists, but it is being used by another tab or application.",
      exactError,
      hints: [
        "Are you using another application that uses the camera or does screen sharing?",
        "Try closing Zoom/Meet/Teams/Photo Booth/OBS/QuickTime and retry.",
        "Close other browser tabs using the camera.",
        "Unplug/replug the camera or restart the browser if the device is stuck.",
      ],
    };
  }

  if (
    errorName === "OverconstrainedError" ||
    errorName === "ConstraintNotSatisfiedError"
  ) {
    return {
      kind: "constraints_not_supported",
      title: "Camera constraints are not supported",
      message: "The selected camera is not enough for start preview.",
      exactError,
      hints: [
        "Try switching to another camera.",
        "Retry preview (the app will fall back to simpler constraints).",
      ],
    };
  }

  if (errorName === "InvalidStateError") {
    return {
      kind: "document_inactive",
      title: "The page is not in an active state",
      message:
        "The browser rejected camera access because the page is not currently active or focused.",
      exactError,
      hints: [
        "Click back into this tab/window and retry.",
        "If you just granted permission in a popup, return to the interview tab and try again.",
      ],
    };
  }

  if (errorName === "AbortError") {
    return {
      kind: "aborted",
      title: "Camera initialization was interrupted",
      message:
        "The browser started camera initialization but aborted before the stream was ready.",
      exactError,
      hints: [
        "Retry camera preview.",
        "Close other camera-using apps and try again.",
      ],
    };
  }

  return {
    kind: "unknown",
    title: "Unable to start camera preview",
    message:
      "The browser returned an unexpected camera error. Check the exact error below and retry after closing other camera apps.",
    exactError:
      exactError ??
      "Unknown camera error (no DOMException name/message was provided)",
    hints: [
      "Retry preview.",
      "Refresh devices.",
      "Check browser and OS camera permissions.",
    ],
  };
}

export function InterviewCameraChooser({
  className,
  onStateChange,
}: InterviewCameraChooserProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const permissionStatusRef = useRef<PermissionStatus | null>(null);

  const [status, setStatus] = useState<CameraStatus>("checking");
  const [permissionState, setPermissionState] =
    useState<CameraPermissionState>("unknown");
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string | undefined>(
    undefined,
  );
  const [diagnostic, setDiagnostic] = useState<CameraDiagnostic | null>(null);
  const [previewInfo, setPreviewInfo] = useState<{
    width?: number;
    height?: number;
    frameRate?: number;
    deviceLabel?: string;
  } | null>(null);
  const [allowProceedWithoutCamera, setAllowProceedWithoutCamera] =
    useState(false);

  const previewActive = status === "previewing" && Boolean(streamRef.current);
  const noCameraDetected = devices.length === 0;

  const stopStream = useCallback(() => {
    const stream = streamRef.current;
    if (!stream) return;
    stream.getTracks().forEach((track) => {
      try {
        track.stop();
      } catch {
        // ignore stop failures on individual tracks
      }
    });
    streamRef.current = null;
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setPreviewInfo(null);
  }, []);

  const enumerateVideoInputs = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) {
      setDevices([]);
      return [];
    }

    try {
      const allDevices = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = allDevices.filter(
        (device) => device.kind === "videoinput",
      );
      setDevices(videoInputs);
      setSelectedDeviceId((current) => {
        if (videoInputs.length === 0) return undefined;
        if (current && videoInputs.some((d) => d.deviceId === current))
          return current;
        const defaultDevice = videoInputs.find((d) => d.deviceId === "default");
        return defaultDevice?.deviceId ?? videoInputs[0]?.deviceId;
      });
      return videoInputs;
    } catch {
      return [];
    }
  }, []);

  const syncPermissionState = useCallback(async () => {
    if (!("permissions" in navigator) || !navigator.permissions?.query) {
      setPermissionState("unsupported");
      return;
    }

    try {
      const permission = await navigator.permissions.query({
        name: "camera" as PermissionName,
      });
      if (permissionStatusRef.current) {
        permissionStatusRef.current.onchange = null;
      }
      permission.onchange = () => {
        setPermissionState(permission.state);
        void enumerateVideoInputs();
      };
      permissionStatusRef.current = permission;
      setPermissionState(permission.state);
    } catch {
      setPermissionState("unknown");
    }
  }, [enumerateVideoInputs]);

  const openCamera = useCallback(async () => {
    setStatus("requesting");
    setDiagnostic(null);

    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      stopStream();
      const currentDevices = await enumerateVideoInputs();
      const nextDiagnostic = buildCameraDiagnostic({
        permissionState,
        noCameraDetected: currentDevices.length === 0,
      });
      setDiagnostic(nextDiagnostic);
      setStatus("error");
      return false;
    }

    const deviceId = selectedDeviceId;
    const preferredConstraints: MediaStreamConstraints = {
      video: deviceId
        ? {
            deviceId: { exact: deviceId },
            width: { ideal: 1280 },
            height: { ideal: 720 },
            facingMode: "user",
          }
        : {
            width: { ideal: 1280 },
            height: { ideal: 720 },
            facingMode: "user",
          },
      audio: false,
    };

    const fallbackConstraints: MediaStreamConstraints = {
      video: deviceId ? { deviceId: { exact: deviceId } } : true,
      audio: false,
    };

    const tryOpen = async (
      constraints: MediaStreamConstraints,
      fallbackAttempted = false,
    ): Promise<boolean> => {
      try {
        stopStream();
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        streamRef.current = stream;

        const videoEl = videoRef.current;
        if (videoEl) {
          videoEl.srcObject = stream;
          videoEl.muted = true;
          await videoEl.play().catch(() => undefined);
        }

        const track = stream.getVideoTracks()[0];
        const settings = track?.getSettings?.() ?? {};
        setPreviewInfo({
          width: settings.width,
          height: settings.height,
          frameRate: settings.frameRate,
          deviceLabel: track?.label || undefined,
        });

        setPermissionState("granted");
        setAllowProceedWithoutCamera(false);
        setDiagnostic(null);
        setStatus("previewing");
        await enumerateVideoInputs();
        return true;
      } catch (error) {
        const errorName = getErrorName(error);
        if (
          !fallbackAttempted &&
          (errorName === "OverconstrainedError" ||
            errorName === "ConstraintNotSatisfiedError")
        ) {
          return tryOpen(fallbackConstraints, true);
        }

        const currentDevices = await enumerateVideoInputs();
        const nextDiagnostic = buildCameraDiagnostic({
          error,
          permissionState,
          noCameraDetected: currentDevices.length === 0,
        });
        stopStream();
        setDiagnostic(nextDiagnostic);
        setStatus("error");
        return false;
      }
    };

    return tryOpen(preferredConstraints);
  }, [enumerateVideoInputs, permissionState, selectedDeviceId, stopStream]);

  useEffect(() => {
    const onDeviceChange = () => {
      void enumerateVideoInputs().then((videoInputs) => {
        if (videoInputs.length > 0) {
          setAllowProceedWithoutCamera(false);
        }
      });
    };
    navigator.mediaDevices?.addEventListener?.("devicechange", onDeviceChange);

    return () => {
      if (permissionStatusRef.current) {
        permissionStatusRef.current.onchange = null;
      }
      navigator.mediaDevices?.removeEventListener?.(
        "devicechange",
        onDeviceChange,
      );
    };
  }, [enumerateVideoInputs]);

  useEffect(() => {
    void (async () => {
      await syncPermissionState();
      const currentDevices = await enumerateVideoInputs();
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        setDiagnostic(
          buildCameraDiagnostic({
            permissionState: permissionStatusRef.current?.state ?? "unknown",
            noCameraDetected: currentDevices.length === 0,
          }),
        );
        setStatus("error");
        return;
      }
      setStatus("idle");
    })();

    return () => {
      stopStream();
    };
  }, [enumerateVideoInputs, stopStream, syncPermissionState]);

  useEffect(() => {
    if (!noCameraDetected && allowProceedWithoutCamera) {
      setAllowProceedWithoutCamera(false);
    }
  }, [allowProceedWithoutCamera, noCameraDetected]);

  useEffect(() => {
    onStateChange?.({
      previewActive,
      allowProceedWithoutCamera,
      noCameraDetected,
      permissionState,
      deviceCount: devices.length,
      selectedDeviceId,
      diagnostic,
    });
  }, [
    allowProceedWithoutCamera,
    devices.length,
    diagnostic,
    noCameraDetected,
    onStateChange,
    permissionState,
    previewActive,
    selectedDeviceId,
  ]);

  useEffect(() => {
    const videoEl = videoRef.current;
    const stream = streamRef.current;
    if (!videoEl || !stream) return;
    videoEl.srcObject = stream;
    videoEl.muted = true;
    void videoEl.play().catch(() => undefined);
  }, [status]);

  return (
    <div className={cn("flex h-full w-full flex-col", className)}>
      <div className="relative min-h-0 flex-1 bg-black">
        {previewActive ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="h-full w-full object-cover scale-x-[-1]"
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-3 px-4 text-center text-white">
            <div className="flex h-16 w-16 items-center justify-center rounded-full border border-white/15 bg-white/10">
              {diagnostic ? (
                <CameraOff className="h-8 w-8 text-rose-200" />
              ) : (
                <Camera className="h-8 w-8 text-white/80" />
              )}
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold">
                {diagnostic?.title ??
                  "Camera preview is required before continuing"}
              </p>
              <p className="text-xs text-white/70">
                {diagnostic?.message ??
                  "Open your camera to verify permissions and confirm the device is working."}
              </p>
            </div>
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/50 to-transparent p-3">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {previewInfo?.width && previewInfo?.height ? (
              <span className="rounded-full border border-emerald-300/25 bg-emerald-500/10 px-2 py-1 text-emerald-100">
                {previewInfo.width}×{previewInfo.height}
                {previewInfo.frameRate
                  ? ` @ ${Math.round(previewInfo.frameRate)}fps`
                  : ""}
              </span>
            ) : null}
          </div>
        </div>
      </div>

      <div className="border-t p-3">
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={() => {
              void openCamera();
            }}
            disabled={status === "requesting"}
            className="h-8 gap-1.5"
          >
            {status === "requesting" ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : previewActive ? (
              <RotateCcw className="h-3.5 w-3.5" />
            ) : (
              <Video className="h-3.5 w-3.5" />
            )}
            {previewActive ? "Restart Preview" : "Open Camera"}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              stopStream();
              setStatus("idle");
            }}
            disabled={!previewActive}
            className="h-8 gap-1.5"
          >
            <VideoOff className="h-3.5 w-3.5" />
            Stop
          </Button>
        </div>

        {diagnostic ? (
          <div className="mb-3 rounded-lg border border-amber-300/20 bg-amber-400/10 p-3 text-xs">
            <div className="mb-1 flex items-center gap-2 font-semibold text-amber-100">
              {diagnostic.kind === "permission_blocked" ||
              diagnostic.kind === "permission_denied" ? (
                <ShieldAlert className="h-4 w-4" />
              ) : (
                <AlertCircle className="h-4 w-4" />
              )}
              {diagnostic.title}
            </div>
            <p className="text-amber-50/90">{diagnostic.message}</p>
            <ul className="mt-2 space-y-1 text-amber-50/90">
              {diagnostic.hints.slice(0, 2).map((hint) => (
                <li key={hint} className="flex gap-2">
                  <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-200" />
                  <span>{hint}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {noCameraDetected ? (
          <div className="mt-3 rounded-lg border border-rose-300/20 bg-rose-400/10 p-3 text-xs text-rose-50">
            <div className="mb-2 flex items-center gap-2 font-semibold">
              <CameraOff className="h-4 w-4" />
              No camera detected on this device
            </div>
            <p className="mb-3 text-rose-100/90">
              Camera is required by default. You can only continue without video
              if you explicitly confirm that this device has no usable camera.
            </p>
            <div className="flex items-start gap-2">
              <Checkbox
                id="interview-no-camera-override"
                checked={allowProceedWithoutCamera}
                onCheckedChange={(checked) => {
                  setAllowProceedWithoutCamera(Boolean(checked));
                }}
              />
              <Label
                htmlFor="interview-no-camera-override"
                className="text-xs leading-relaxed text-rose-50"
              >
                I confirm this device does not have a working camera and I want
                to continue without video.
              </Label>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
