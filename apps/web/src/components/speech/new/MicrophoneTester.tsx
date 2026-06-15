"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Mic, StopCircle, RefreshCw, CheckCircle2, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";
import WaveformVisualizer from "./WaveformVisualizer";

/* ─── Decorative Sparkle ─── */

function Sparkle({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 10 10" fill="currentColor" aria-hidden="true" focusable="false">
      <path d="M5 0L5.6 3.5L9 2L6.5 4.5L10 5L6.5 5.5L9 8L5.6 6.5L5 10L4.4 6.5L1 8L3.5 5.5L0 5L3.5 4.5L1 2L4.4 3.5L5 0Z" />
    </svg>
  );
}

const SILENCE_TIMEOUT_MS = 5000;
const AUDIO_DETECTION_THRESHOLD = 35;

interface MicrophoneTesterProps {
  onStatusChange?: (status: "idle" | "testing" | "error") => void;
  onSuccess?: () => void;
  className?: string;
  isConfirmed?: boolean;
}

export default function MicrophoneTester({
  onStatusChange,
  onSuccess,
  className,
  isConfirmed = false,
}: MicrophoneTesterProps) {
  type MicPermissionState = PermissionState | "unknown";

  const [isTesting, setIsTesting] = useState(false);
  const [audioStream, setAudioStream] = useState<MediaStream | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [permissionState, setPermissionState] =
    useState<MicPermissionState>("unknown");
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [silenceWarning, setSilenceWarning] = useState(false);

  const hasPermission = permissionState === "granted";
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const audioDetectionRef = useRef<{ context: AudioContext; interval: ReturnType<typeof setInterval> } | null>(null);
  const audioStreamRef = useRef<MediaStream | null>(null);
  const activeRequestIdRef = useRef(0);

  const clearSilenceTimer = useCallback(() => {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }, []);

  const clearAudioDetection = useCallback(() => {
    if (audioDetectionRef.current) {
      clearInterval(audioDetectionRef.current.interval);
      audioDetectionRef.current.context.close().catch(() => {});
      audioDetectionRef.current = null;
    }
  }, []);

  const enumerateAudioInputs = useCallback(async () => {
    try {
      const devs = await navigator.mediaDevices.enumerateDevices();
      const audioInputs = devs.filter(
        (device) =>
          device.kind === "audioinput" && device.deviceId.trim() !== "",
      );
      setDevices(audioInputs);
      setSelectedDeviceId((current) => {
        if (audioInputs.length === 0) return "";
        if (current && audioInputs.some((d) => d.deviceId === current)) {
          return current;
        }
        const defaultDev = audioInputs.find((d) => d.deviceId === "default");
        return defaultDev?.deviceId ?? audioInputs[0].deviceId;
      });
    } catch {}
  }, []);

  const stopTesting = useCallback(() => {
    clearSilenceTimer();
    clearAudioDetection();
    setSilenceWarning(false);
    if (audioStream) {
      audioStream.getTracks().forEach((track) => track.stop());
      setAudioStream(null);
      audioStreamRef.current = null;
    }
    setIsTesting(false);
    onStatusChange?.("idle");
  }, [audioStream, clearAudioDetection, clearSilenceTimer, onStatusChange]);

  const startTesting = useCallback(async (deviceId?: string) => {
    const requestId = ++activeRequestIdRef.current;
    clearSilenceTimer();
    clearAudioDetection();
    setSilenceWarning(false);

    if (audioStream) {
      audioStream.getTracks().forEach((track) => track.stop());
      setAudioStream(null);
    }

    const targetDeviceId = deviceId ?? selectedDeviceId;

    try {
      const constraints = {
        audio: targetDeviceId ? { deviceId: { exact: targetDeviceId } } : true,
      };
      const stream = await navigator.mediaDevices.getUserMedia(constraints);
      if (requestId !== activeRequestIdRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      audioStreamRef.current = stream;
      setAudioStream(stream);
      setIsTesting(true);
      setError(null);
      onStatusChange?.("testing");
    } catch {
      setError("Unable to access microphone. Please check permissions.");
      setPermissionState("denied");
      onStatusChange?.("error");
    }
  }, [audioStream, clearAudioDetection, clearSilenceTimer, onStatusChange, selectedDeviceId]);

  const requestMicrophonePermission = useCallback(async () => {
    setIsRequestingPermission(true);
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setPermissionState("granted");
      await enumerateAudioInputs();
      return true;
    } catch {
      setPermissionState("denied");
      setError(
        "Microphone permission is required. Please allow access in your browser settings.",
      );
      onStatusChange?.("error");
      return false;
    } finally {
      setIsRequestingPermission(false);
    }
  }, [enumerateAudioInputs, onStatusChange]);

  // Auto-start when permission state resolves
  useEffect(() => {
    let permissionStatus: PermissionStatus | null = null;
    let cancelled = false;

    const syncPermissionAndDevices = async () => {
      try {
        if ("permissions" in navigator && navigator.permissions?.query) {
          permissionStatus = await navigator.permissions.query({
            name: "microphone" as PermissionName,
          });
          if (cancelled) return;
          setPermissionState(permissionStatus.state);
          if (permissionStatus.state === "granted") {
            await enumerateAudioInputs();
          }
          const handlePermissionChange = () => {
            setPermissionState(permissionStatus?.state ?? "unknown");
            if (permissionStatus?.state === "granted") {
              void enumerateAudioInputs();
            } else {
              setDevices([]);
              setSelectedDeviceId("");
              stopTesting();
            }
          };
          permissionStatus.addEventListener("change", handlePermissionChange);
          return () => {
            permissionStatus?.removeEventListener(
              "change",
              handlePermissionChange,
            );
          };
        }
      } catch {}
      setPermissionState("unknown");
    };

    let cleanupPermissionListener: (() => void) | void;
    void (async () => {
      cleanupPermissionListener = await syncPermissionAndDevices();
    })();

    const handleDeviceChange = () => {
      if (hasPermission) {
        void enumerateAudioInputs();
      }
    };
    navigator.mediaDevices.addEventListener("devicechange", handleDeviceChange);

    return () => {
      cancelled = true;
      cleanupPermissionListener?.();
      navigator.mediaDevices.removeEventListener(
        "devicechange",
        handleDeviceChange,
      );
    };
  }, [enumerateAudioInputs, hasPermission, stopTesting]);


  // Audio activity detection + silence timer
  useEffect(() => {
    if (!isTesting || !audioStream) return;

    const AudioContextClass =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;

    const context = new AudioContextClass();
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;

    let source: MediaStreamAudioSourceNode;
    try {
      source = context.createMediaStreamSource(audioStream);
      source.connect(analyser);
    } catch {
      context.close().catch(() => {});
      return;
    }

    const dataArray = new Uint8Array(analyser.frequencyBinCount);

    const interval = setInterval(() => {
      analyser.getByteFrequencyData(dataArray);
      const avg = dataArray.reduce((sum, v) => sum + v, 0) / dataArray.length;
      if (avg > AUDIO_DETECTION_THRESHOLD) {
        // Audio detected — auto-pass
        clearInterval(interval);
        source.disconnect();
        context.close().catch(() => {});
        audioDetectionRef.current = null;
        clearSilenceTimer();
        setIsTesting(false);
        setSilenceWarning(false);
        if (audioStream) {
          audioStream.getTracks().forEach((track) => track.stop());
          setAudioStream(null);
        }
        onStatusChange?.("idle");
        onSuccess?.();
      }
    }, 200);

    audioDetectionRef.current = { context, interval };

    // Start silence warning timer
    silenceTimerRef.current = setTimeout(() => {
      setSilenceWarning(true);
    }, SILENCE_TIMEOUT_MS);

    return () => {
      clearInterval(interval);
      clearSilenceTimer();
      source.disconnect();
      context.close().catch(() => {});
      audioDetectionRef.current = null;
    };
  }, [isTesting, audioStream, clearSilenceTimer, onStatusChange, onSuccess]);

  // Clean up on unmount
  useEffect(() => {
    return () => {
      clearSilenceTimer();
      clearAudioDetection();
      audioStreamRef.current?.getTracks().forEach((track) => track.stop());
      audioStreamRef.current = null;
    };
    // intentionally only on unmount
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (error) {
    return (
      <div className={cn("w-full transition-all duration-300", className)}>
        <Button
          onClick={() => startTesting()}
          variant="destructive"
          className="w-full justify-between"
        >
          <span className="flex items-center gap-2">
            <RefreshCw className="h-4 w-4" />
            Retry Microphone
          </span>
          <span className="text-xs opacity-80">Access Denied</span>
        </Button>
        <p className="text-xs text-rose-600 mt-1">{error}</p>
      </div>
    );
  }

  // Confirmed State (Success)
  if (isConfirmed) {
    return (
      <div
        className={cn(
          "w-full h-full flex flex-col items-center justify-center text-center space-y-3",
          className,
        )}
      >
        <div className="h-12 w-12 rounded-full bg-emerald-100 flex items-center justify-center text-emerald-600 mx-auto">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <div>
          <h4 className="text-sm font-semibold text-slate-900">Microphone Verified</h4>
          <p className="text-xs text-slate-500 max-w-50 mx-auto">
            Audio input is clear and ready for recording.
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="text-xs text-slate-400 hover:text-slate-600"
          onClick={() => startTesting()}
        >
          Test Again
        </Button>
      </div>
    );
  }

  if (isTesting) {
    return (
      <div className={cn("flex flex-col gap-2 w-full h-full", className)}>
        <div className="flex items-center gap-2 flex-1">
          {/* Stop Button */}
          <Button
            size="icon"
            variant="ghost"
            className="h-10 w-10 shrink-0 text-rose-600 hover:bg-rose-50 hover:text-rose-700 rounded-full"
            onClick={stopTesting}
            title="Stop Testing"
          >
            <StopCircle className="h-6 w-6 fill-current" />
          </Button>

          {/* Waveform */}
          <div className="flex-1 h-12 bg-slate-50 rounded-lg overflow-hidden relative border border-slate-100 shadow-inner">
            <WaveformVisualizer
              isActive={true}
              audioStream={audioStream}
              className="h-full w-full border-0 rounded-none bg-transparent"
              barColor="#335dd3"
            />
          </div>
        </div>

        <div className="w-full">
          <Select
            value={selectedDeviceId}
            onValueChange={(val) => {
              setSelectedDeviceId(val);
              setSilenceWarning(false);
              void startTesting(val);
            }}
          >
            <SelectTrigger className="w-full h-9 bg-white border-slate-200 text-xs">
              <SelectValue placeholder="Select Mic" />
            </SelectTrigger>
            <SelectContent>
              {devices.map((device) => (
                <SelectItem key={device.deviceId} value={device.deviceId}>
                  {device.label || `Microphone ${device.deviceId.slice(0, 5)}...`}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {silenceWarning ? (
          <div role="alert" className="flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
            <p className="text-[11px] text-amber-700">
              No audio detected. Check your microphone connection or select a different device above.
            </p>
          </div>
        ) : (
          <p className="text-[10px] text-center text-slate-400">
            Speak into your mic — it will be confirmed automatically.
          </p>
        )}
      </div>
    );
  }

  // Idle State — permission not yet granted
  if (!hasPermission) {
    return (
      <div className={cn("w-full transition-all duration-300", className)}>
        <Button
          type="button"
          className="relative w-full overflow-hidden rounded-xl bg-linear-to-r from-[#16a34a] to-[#22c55e] h-10 font-medium text-white shadow-md shadow-[#22c55e]/20 hover:from-[#15803d] hover:to-[#16a34a] transition-all"
          onClick={requestMicrophonePermission}
          disabled={isRequestingPermission}
        >
          <Sparkle className="absolute left-6 top-3 h-2 w-2 text-white/40 pointer-events-none" />
          <Sparkle className="absolute right-[20%] top-2 h-1.5 w-1.5 text-white/50 pointer-events-none" />
          <Sparkle className="absolute right-12 bottom-2 h-3 w-3 text-white/30 pointer-events-none" />
          <div className="flex items-center gap-2 relative z-10 w-full justify-center">
            <Mic className="h-4 w-4 text-white" />
            <span>
              {isRequestingPermission ? "Requesting permission..." : "Allow Microphone Access"}
            </span>
          </div>
        </Button>
        {permissionState === "denied" ? (
          <p className="text-[11px] text-rose-600 mt-2 text-center">
            Microphone access was denied. Enable it in your browser settings and try again.
          </p>
        ) : null}
      </div>
    );
  }

  // Permission granted — user must click to start
  return (
    <div className={cn("w-full flex flex-col gap-2", className)}>
      <Button
        type="button"
        className="relative w-full overflow-hidden rounded-xl bg-linear-to-r from-[#335dd3] to-[#4f78e8] h-10 font-medium text-white shadow-md hover:from-[#2748b8] hover:to-[#335dd3] transition-all"
        onClick={() => startTesting()}
      >
        <div className="flex items-center gap-2 relative z-10 w-full justify-center">
          <Mic className="h-4 w-4 text-white" />
          <span>Start Mic Test</span>
        </div>
      </Button>
      {devices.length > 1 && (
        <Select
          value={selectedDeviceId}
          onValueChange={(val) => setSelectedDeviceId(val)}
        >
          <SelectTrigger className="w-full h-9 bg-white border-slate-200 text-xs">
            <SelectValue placeholder="Select Mic" />
          </SelectTrigger>
          <SelectContent>
            {devices.map((device) => (
              <SelectItem key={device.deviceId} value={device.deviceId}>
                {device.label || `Microphone ${device.deviceId.slice(0, 5)}...`}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}
