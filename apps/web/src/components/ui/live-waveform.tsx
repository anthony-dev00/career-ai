"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

type WaveformMode = "scrolling" | "static";

export interface LiveWaveformProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "onError"> {
  active?: boolean;
  deviceId?: string;
  processing?: boolean;
  barWidth?: number;
  barHeight?: number;
  barGap?: number;
  barRadius?: number;
  barColor?: string;
  fadeEdges?: boolean;
  fadeWidth?: number;
  height?: string | number;
  sensitivity?: number;
  smoothingTimeConstant?: number;
  fftSize?: number;
  historySize?: number;
  updateRate?: number;
  mode?: WaveformMode;
  onError?: (error: Error) => void;
  onStreamReady?: (stream: MediaStream) => void;
  onStreamEnd?: () => void;
}

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

const average = (values: Uint8Array<ArrayBufferLike>) => {
  if (values.length === 0) return 0;
  let total = 0;
  for (let i = 0; i < values.length; i += 1) {
    total += values[i];
  }
  return total / values.length;
};

export function LiveWaveform({
  active = false,
  deviceId,
  processing = false,
  barWidth = 3,
  barHeight = 4,
  barGap = 1,
  barRadius = 1.5,
  barColor,
  fadeEdges = true,
  fadeWidth = 24,
  height = 64,
  sensitivity = 1,
  smoothingTimeConstant = 0.8,
  fftSize = 256,
  historySize = 60,
  updateRate = 30,
  mode = "static",
  onError,
  onStreamReady,
  onStreamEnd,
  className,
  style,
  ...props
}: LiveWaveformProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const audioContextRef = React.useRef<AudioContext | null>(null);
  const analyserRef = React.useRef<AnalyserNode | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const sourceRef = React.useRef<MediaStreamAudioSourceNode | null>(null);
  const frameRef = React.useRef<number | null>(null);
  const resizeObserverRef = React.useRef<ResizeObserver | null>(null);
  const dataRef = React.useRef<Uint8Array<ArrayBuffer> | null>(null);
  const historyRef = React.useRef<number[]>([]);
  const lastUpdateRef = React.useRef(0);
  const activeDeviceKeyRef = React.useRef<string | null>(null);

  const stop = React.useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }

    sourceRef.current?.disconnect();
    sourceRef.current = null;

    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      onStreamEnd?.();
    }

    const ctx = audioContextRef.current;
    if (ctx) {
      void ctx.close().catch(() => undefined);
      audioContextRef.current = null;
    }

    analyserRef.current = null;
    dataRef.current = null;
    historyRef.current = [];
    activeDeviceKeyRef.current = null;
  }, [onStreamEnd]);

  const ensureStream = React.useCallback(async () => {
    if (streamRef.current || !active) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: deviceId ? { deviceId: { exact: deviceId } } : true,
      });
      const requestedKey = deviceId ?? "__default__";
      const audioCtx = new AudioContext();
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = fftSize;
      analyser.smoothingTimeConstant = smoothingTimeConstant;

      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      audioContextRef.current = audioCtx;
      analyserRef.current = analyser;
      sourceRef.current = source;
      streamRef.current = stream;
      dataRef.current = new Uint8Array(analyser.frequencyBinCount);
      activeDeviceKeyRef.current = requestedKey;
      onStreamReady?.(stream);
    } catch (error) {
      if (error instanceof Error) {
        onError?.(error);
      } else {
        onError?.(new Error("Failed to initialize waveform microphone stream."));
      }
    }
  }, [active, deviceId, fftSize, onError, onStreamReady, smoothingTimeConstant]);

  const syncCanvasSize = React.useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.max(1, Math.floor(rect.width * dpr));
    canvas.height = Math.max(1, Math.floor(rect.height * dpr));
  }, []);

  React.useEffect(() => {
    syncCanvasSize();
    const container = containerRef.current;
    if (!container) return;

    const observer = new ResizeObserver(() => syncCanvasSize());
    observer.observe(container);
    resizeObserverRef.current = observer;

    return () => {
      resizeObserverRef.current?.disconnect();
      resizeObserverRef.current = null;
    };
  }, [syncCanvasSize]);

  React.useEffect(() => {
    if (!active) {
      stop();
      return;
    }

    const requestedKey = deviceId ?? "__default__";
    if (
      streamRef.current &&
      activeDeviceKeyRef.current &&
      activeDeviceKeyRef.current !== requestedKey
    ) {
      stop();
    }

    void ensureStream();
  }, [active, deviceId, ensureStream, stop]);

  React.useEffect(() => {
    return () => {
      stop();
    };
  }, [stop]);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const draw = (timestamp: number) => {
      const dpr = window.devicePixelRatio || 1;
      const width = canvas.width / dpr;
      const heightPx = canvas.height / dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, heightPx);

      const fallbackColor =
        barColor ||
        (containerRef.current
          ? getComputedStyle(containerRef.current).color
          : "#334155");

      if (active && analyserRef.current && dataRef.current) {
        const analyser = analyserRef.current;
        const data = dataRef.current;
        analyser.getByteFrequencyData(data);

        if (mode === "scrolling") {
          if (timestamp - lastUpdateRef.current >= updateRate) {
            const level = clamp((average(data) / 255) * sensitivity, 0, 1);
            historyRef.current = [...historyRef.current, level].slice(-historySize);
            lastUpdateRef.current = timestamp;
          }

          drawScrolling({
            ctx,
            width,
            height: heightPx,
            levels: historyRef.current,
            barWidth,
            barGap,
            barHeight,
            barRadius,
            color: fallbackColor,
          });
        } else {
          drawStatic({
            ctx,
            width,
            height: heightPx,
            data,
            sensitivity,
            barWidth,
            barGap,
            barHeight,
            barRadius,
            color: fallbackColor,
          });
        }
      } else if (processing) {
        drawProcessing({
          ctx,
          width,
          height: heightPx,
          timestamp,
          barWidth,
          barGap,
          barHeight,
          barRadius,
          color: fallbackColor,
        });
      } else {
        drawIdle({
          ctx,
          width,
          height: heightPx,
          barWidth,
          barGap,
          barHeight,
          barRadius,
          color: fallbackColor,
        });
      }

      if (fadeEdges && width > 0 && heightPx > 0) {
        const safeFadeWidth = clamp(fadeWidth, 0, width / 2);
        if (safeFadeWidth > 0) {
          ctx.save();
          ctx.globalCompositeOperation = "destination-in";
          const gradient = ctx.createLinearGradient(0, 0, width, 0);
          gradient.addColorStop(0, "rgba(0,0,0,0)");
          gradient.addColorStop(safeFadeWidth / width, "rgba(0,0,0,1)");
          gradient.addColorStop(1 - safeFadeWidth / width, "rgba(0,0,0,1)");
          gradient.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = gradient;
          ctx.fillRect(0, 0, width, heightPx);
          ctx.restore();
        }
      }

      frameRef.current = requestAnimationFrame(draw);
    };

    frameRef.current = requestAnimationFrame(draw);
    return () => {
      if (frameRef.current !== null) {
        cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    };
  }, [
    active,
    barColor,
    barGap,
    barHeight,
    barRadius,
    barWidth,
    fadeEdges,
    fadeWidth,
    historySize,
    mode,
    processing,
    sensitivity,
    updateRate,
  ]);

  return (
    <div
      ref={containerRef}
      className={cn("relative w-full overflow-hidden", className)}
      style={{ ...style, height }}
      {...props}
    >
      <canvas ref={canvasRef} className="h-full w-full" />
    </div>
  );
}

type DrawingConfig = {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  barWidth: number;
  barGap: number;
  barHeight: number;
  barRadius: number;
  color: string;
};

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
) {
  const safeRadius = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + safeRadius, y);
  ctx.lineTo(x + width - safeRadius, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + safeRadius);
  ctx.lineTo(x + width, y + height - safeRadius);
  ctx.quadraticCurveTo(x + width, y + height, x + width - safeRadius, y + height);
  ctx.lineTo(x + safeRadius, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - safeRadius);
  ctx.lineTo(x, y + safeRadius);
  ctx.quadraticCurveTo(x, y, x + safeRadius, y);
  ctx.closePath();
}

function drawIdle({
  ctx,
  width,
  height,
  barWidth,
  barGap,
  barHeight,
  barRadius,
  color,
}: DrawingConfig) {
  const bars = Math.max(1, Math.floor((width + barGap) / (barWidth + barGap)));
  const totalWidth = bars * barWidth + (bars - 1) * barGap;
  const startX = (width - totalWidth) / 2;
  const y = (height - barHeight) / 2;

  ctx.fillStyle = color;
  ctx.globalAlpha = 0.35;
  for (let i = 0; i < bars; i += 1) {
    const x = startX + i * (barWidth + barGap);
    drawRoundedRect(ctx, x, y, barWidth, barHeight, barRadius);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawProcessing({
  ctx,
  width,
  height,
  timestamp,
  barWidth,
  barGap,
  barHeight,
  barRadius,
  color,
}: DrawingConfig & { timestamp: number }) {
  const bars = Math.max(1, Math.floor((width + barGap) / (barWidth + barGap)));
  const totalWidth = bars * barWidth + (bars - 1) * barGap;
  const startX = (width - totalWidth) / 2;
  const centerY = height / 2;
  const t = timestamp / 420;

  ctx.fillStyle = color;
  for (let i = 0; i < bars; i += 1) {
    const phase = i * 0.42 + t;
    const amp = Math.abs(Math.sin(phase));
    const h = barHeight + amp * height * 0.28;
    const y = centerY - h / 2;
    const x = startX + i * (barWidth + barGap);
    drawRoundedRect(ctx, x, y, barWidth, h, barRadius);
    ctx.fill();
  }
}

function drawStatic({
  ctx,
  width,
  height,
  data,
  sensitivity,
  barWidth,
  barGap,
  barHeight,
  barRadius,
  color,
}: DrawingConfig & { data: Uint8Array<ArrayBufferLike>; sensitivity: number }) {
  const bars = Math.max(1, Math.floor((width + barGap) / (barWidth + barGap)));
  const totalWidth = bars * barWidth + (bars - 1) * barGap;
  const startX = (width - totalWidth) / 2;
  const centerY = height / 2;

  ctx.fillStyle = color;
  for (let i = 0; i < bars; i += 1) {
    const dataIndex = Math.floor((i / Math.max(1, bars - 1)) * (data.length - 1));
    const value = clamp((data[dataIndex] / 255) * sensitivity, 0, 1);
    const h = barHeight + value * height * 0.65;
    const y = centerY - h / 2;
    const x = startX + i * (barWidth + barGap);
    drawRoundedRect(ctx, x, y, barWidth, h, barRadius);
    ctx.fill();
  }
}

function drawScrolling({
  ctx,
  width,
  height,
  levels,
  barWidth,
  barGap,
  barHeight,
  barRadius,
  color,
}: DrawingConfig & { levels: number[] }) {
  ctx.fillStyle = color;
  const stride = barWidth + barGap;

  for (let i = 0; i < levels.length; i += 1) {
    const level = clamp(levels[levels.length - 1 - i], 0, 1);
    const h = barHeight + level * height * 0.8;
    const x = width - (i + 1) * stride;
    if (x + barWidth < 0) break;
    const y = (height - h) / 2;
    drawRoundedRect(ctx, x, y, barWidth, h, barRadius);
    ctx.fill();
  }
}
