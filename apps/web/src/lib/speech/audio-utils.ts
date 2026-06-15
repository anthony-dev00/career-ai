// Audio processing utilities for speech analysis

// Linear interpolation resampler
export function resampleTo16k(
  samples: Float32Array,
  inputRate: number
): Float32Array {
  if (inputRate === 16000) return samples;
  const ratio = inputRate / 16000;
  const newLength = Math.round(samples.length / ratio);
  const resampled = new Float32Array(newLength);

  for (let i = 0; i < newLength; i++) {
    const idx = i * ratio;
    const i0 = Math.floor(idx);
    const i1 = Math.min(i0 + 1, samples.length - 1);
    const t = idx - i0;
    resampled[i] = samples[i0] * (1 - t) + samples[i1] * t; // linear interpolation
  }
  return resampled;
}

// Convert float32 to 16-bit PCM
export function floatTo16BitPCM(float32: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buffer);
  let offset = 0;
  for (let i = 0; i < float32.length; i++, offset += 2) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  return buffer;
}

// Format duration helper
export const formatDuration = (seconds: number): string => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, "0")}:${secs
    .toString()
    .padStart(2, "0")}`;
};

// Send audio chunk to API (mock for now)
export const sendAudioChunk = async (audioChunk: Blob): Promise<void> => {
  try {
    const formData = new FormData();
    formData.append("audio", audioChunk, "audio.wav");

    await fetch("/api/coach/audio", {
      method: "POST",
      body: formData,
    });
  } catch {
    // Silently handle errors for now
  }
};

// Audio processing constants
export const SAMPLE_RATE = 16000;
export const API_BASE = "wss://api.deepgram.com/v1/listen";

// WebSocket parameters configuration for Deepgram
export const getWebSocketParams = () =>
  new URLSearchParams({
    model: "nova-3",
    language: "en-US",
    encoding: "linear16",
    sample_rate: SAMPLE_RATE.toString(),
    punctuate: "true",
    interim_results: "true",
  });

// Utility to check if browser supports required audio APIs
export const checkAudioSupport = (): {
  supported: boolean;
  missing: string[];
} => {
  const missing: string[] = [];

  if (typeof window === "undefined") {
    return { supported: false, missing: ["window"] };
  }

  if (!navigator.mediaDevices?.getUserMedia) {
    missing.push("getUserMedia");
  }

  if (!window.AudioContext && !window.webkitAudioContext) {
    missing.push("AudioContext");
  }

  if (!window.WebSocket) {
    missing.push("WebSocket");
  }

  return {
    supported: missing.length === 0,
    missing,
  };
};

// Initialize audio context with proper error handling
export const createAudioContext = (): AudioContext | null => {
  try {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    return new AudioContextClass();
  } catch {
    return null;
  }
};

// Audio permissions check
export const checkMicrophonePermission = async (): Promise<{
  granted: boolean;
  error?: string;
}> => {
  try {
    if (!navigator.permissions) {
      // Fallback: try to get media stream
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      return { granted: true };
    }

    const permission = await navigator.permissions.query({
      name: "microphone" as PermissionName,
    });
    return { granted: permission.state === "granted" };
  } catch (error) {
    return {
      granted: false,
      error: error instanceof Error ? error.message : "Permission check failed",
    };
  }
};

// Audio quality analyzer
export const analyzeAudioQuality = (
  audioBuffer: ArrayBuffer
): {
  quality: "excellent" | "good" | "fair" | "poor";
  metrics: {
    size: number;
    estimatedDuration: number;
    avgAmplitude?: number;
  };
} => {
  const size = audioBuffer.byteLength;
  const estimatedDuration = size / (SAMPLE_RATE * 2); // 16-bit samples

  let quality: "excellent" | "good" | "fair" | "poor" = "poor";

  if (size > 32000) quality = "fair"; // > 1 second of audio
  if (size > 160000) quality = "good"; // > 5 seconds of audio
  if (size > 320000) quality = "excellent"; // > 10 seconds of audio

  return {
    quality,
    metrics: {
      size,
      estimatedDuration,
    },
  };
};

// Extend Window interface for audio context support
declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}
