"use client";

import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

interface WaveformVisualizerProps {
  isActive: boolean;
  audioStream: MediaStream | null;
  className?: string;
  barColor?: string;
}

type AudioContextWindow = Window & {
  webkitAudioContext?: typeof AudioContext;
};

export default function WaveformVisualizer({
  isActive,
  audioStream,
  className,
  barColor = "#335dd3",
}: WaveformVisualizerProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  useEffect(() => {
    // Cleanup function to stop current processing
    const cleanupAudio = () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
        animationFrameRef.current = null;
      }

      if (sourceRef.current) {
        sourceRef.current.disconnect();
        sourceRef.current = null;
      }

      if (analyserRef.current) {
        analyserRef.current.disconnect();
        analyserRef.current = null;
      }

      // We generally keep context alive, but close if we are definitely done?
      // For now, let's keep it but ensure we handle state changes.
    };

    if (!isActive || !audioStream) {
      cleanupAudio();
      // Clear canvas
      if (canvasRef.current) {
        const ctx = canvasRef.current.getContext("2d");
        if (ctx)
          ctx.clearRect(
            0,
            0,
            canvasRef.current.width,
            canvasRef.current.height,
          );
      }
      return;
    }

    // Initialize Audio
    if (!audioContextRef.current) {
      const audioContextClass =
        window.AudioContext || (window as AudioContextWindow).webkitAudioContext;
      if (!audioContextClass) {
        return;
      }
      audioContextRef.current = new audioContextClass();
    }

    // Resume context if suspended (browser requirements)
    if (audioContextRef.current.state === "suspended") {
      audioContextRef.current.resume();
    }

    const audioContext = audioContextRef.current;

    // Create Analyser
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 256;
    analyserRef.current = analyser;

    // Create Source from Stream
    try {
      const source = audioContext.createMediaStreamSource(audioStream);
      source.connect(analyser);
      sourceRef.current = source;
    } catch {
      return;
    }

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    const canvas = canvasRef.current;

    if (!canvas) return;
    const canvasCtx = canvas.getContext("2d");
    if (!canvasCtx) return;

    const draw = () => {
      animationFrameRef.current = requestAnimationFrame(draw);
      analyser.getByteFrequencyData(dataArray);

      canvasCtx.clearRect(0, 0, canvas.width, canvas.height);

      const barWidth = (canvas.width / bufferLength) * 2.5;
      let barHeight;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        barHeight = (dataArray[i] / 255) * canvas.height;

        canvasCtx.fillStyle = barColor;

        // Center vertically
        const y = (canvas.height - barHeight) / 2;

        if (barHeight > 0) {
          if (canvasCtx.roundRect) {
            canvasCtx.beginPath();
            canvasCtx.roundRect(x, y, barWidth, barHeight, [2]);
            canvasCtx.fill();
          } else {
            canvasCtx.fillRect(x, y, barWidth, barHeight);
          }
        }

        x += barWidth + 1;
      }
    };

    draw();

    return cleanupAudio;
  }, [isActive, audioStream, barColor]);

  return (
    <div
      className={cn(
        "relative h-24 w-full overflow-hidden bg-slate-50 rounded-lg border border-slate-100",
        className,
      )}
    >
      {!isActive && (
        <div className="absolute inset-0 flex items-center justify-center text-slate-400 text-sm">
          <div className="flex flex-col items-center gap-2">
            <div className="h-0.5 w-16 bg-slate-200" />
            <span>Ready to test</span>
          </div>
        </div>
      )}
      <canvas
        ref={canvasRef}
        width={600}
        height={120} // Double height for retina/smoothness usually, or match styling
        className="h-full w-full object-contain"
      />
    </div>
  );
}
