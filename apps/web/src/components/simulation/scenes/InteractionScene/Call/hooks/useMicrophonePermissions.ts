import { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";

export type MicPermissionStatus = "unknown" | "prompt" | "granted" | "denied";

interface UseMicrophonePermissionsResult {
  status: MicPermissionStatus;
  loading: boolean;
  request: () => Promise<void>;
  buttonLabel: string;
  overlayVisible: boolean;
}

export function useMicrophonePermissions(
  microphoneConstraints?: MediaTrackConstraints
): UseMicrophonePermissionsResult {
  const [status, setStatus] = useState<MicPermissionStatus>("unknown");
  const [loading, setLoading] = useState(false);

  const request = useCallback(async () => {
    if (loading) return;
    if (typeof navigator === "undefined") return;

    setLoading(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: microphoneConstraints,
      });
      stream.getTracks().forEach((track) => track.stop());
      setStatus("granted");
    } catch {
      setStatus("denied");
      toast.error("Activate your mic");
    } finally {
      setLoading(false);
    }
  }, [loading, microphoneConstraints]);

  useEffect(() => {
    if (typeof window === "undefined") return;

    let cancelled = false;
    let permissionStatus: PermissionStatus | null = null;

    const updateState = (state: PermissionState) => {
      if (cancelled) return;
      if (state === "granted") {
        setStatus("granted");
      } else if (state === "denied") {
        setStatus("denied");
      } else {
        setStatus("prompt");
      }
    };

    const detectPermission = async () => {
      if (!navigator.permissions?.query) {
        setStatus((current) => (current === "unknown" ? "prompt" : current));
        return;
      }
      try {
        const statusResult = await navigator.permissions.query({
          name: "microphone" as PermissionName,
        });
        if (cancelled) return;
        permissionStatus = statusResult;
        updateState(statusResult.state);
        statusResult.onchange = () => {
          updateState(statusResult.state);
        };
      } catch {
        if (!cancelled) {
          setStatus("prompt");
        }
      }
    };

    void detectPermission();

    return () => {
      cancelled = true;
      if (permissionStatus) {
        permissionStatus.onchange = null;
      }
    };
  }, []);

  const buttonLabel = useMemo(() => {
    if (loading) return "Requesting…";
    if (status === "denied") return "Try mic again";
    return "Enable microphone";
  }, [loading, status]);

  return {
    status,
    loading,
    request,
    buttonLabel,
    overlayVisible: status !== "granted",
  };
}
