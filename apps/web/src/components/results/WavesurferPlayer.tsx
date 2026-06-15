"use client";

/**
 * WavesurferPlayer — single audio surface for the Speech results page.
 *
 * Replaces (one component for all of these):
 *   - AudioStrip (slim waveform with markers + scrub)
 *   - LoudnessChart (separate per-100ms RMS chart over R2 fetch + decode)
 *   - AudioPlayer (the unused <audio> wrapper)
 *   - playRange() (manual timeupdate auto-pause hack)
 *
 * Wavesurfer decodes the audio once, draws the waveform, owns playback, and
 * exposes `play(start, end)` natively so we no longer babysit a timeupdate
 * listener. Markers ride on the RegionsPlugin as zero-width regions.
 *
 * Exposed via ref so parent buttons (issue chips, rewrite chips, highlight
 * chips) can drive playback without lifting state into React.
 */

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { Pause, Play } from "lucide-react";
import WaveSurfer from "wavesurfer.js";
import RegionsPlugin from "wavesurfer.js/dist/plugins/regions.js";
import TimelinePlugin from "wavesurfer.js/dist/plugins/timeline.js";

import { cn } from "@/lib/utils";

export interface WaveMarker {
  at: number;
  kind: "filler" | "long-pause" | "issue" | "highlight" | "transition";
  label: string;
}

const MARKER_COLOR: Record<WaveMarker["kind"], string> = {
  filler: "#CF4A00",
  "long-pause": "#94A3B8",
  issue: "#C7000A",
  highlight: "#0B7B3E",
  transition: "#0056D2",
};

export type WavesurferPlayerHandle = {
  seek: (seconds: number) => void;
  play: () => void;
  pause: () => void;
  playRange: (start: number, end: number) => void;
  getDuration: () => number;
};

interface Props {
  audioUrl: string;
  markers?: WaveMarker[];
  height?: number;
  onReady?: (durationSec: number) => void;
}

function formatTime(s: number): string {
  if (!Number.isFinite(s) || s < 0) return "0:00";
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return `${m}:${sec.toString().padStart(2, "0")}`;
}

export const WavesurferPlayer = forwardRef<WavesurferPlayerHandle, Props>(
  function WavesurferPlayer(
    { audioUrl, markers = [], height = 72, onReady },
    ref,
  ) {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const timelineRef = useRef<HTMLDivElement | null>(null);
    const wsRef = useRef<WaveSurfer | null>(null);
    const regionsRef = useRef<ReturnType<typeof RegionsPlugin.create> | null>(
      null,
    );
    const [isPlaying, setIsPlaying] = useState(false);
    const [duration, setDuration] = useState(0);
    const [currentTime, setCurrentTime] = useState(0);
    const [isReady, setIsReady] = useState(false);

    // Init wavesurfer once per audioUrl.
    useEffect(() => {
      if (!containerRef.current || !audioUrl) return;
      const regions = RegionsPlugin.create();
      const timeline = TimelinePlugin.create({
        height: 14,
        timeInterval: 5,
        primaryLabelInterval: 10,
        style: {
          fontSize: "10px",
          color: "#6B7280",
        },
      });
      const ws = WaveSurfer.create({
        container: containerRef.current,
        url: audioUrl,
        waveColor: "#C7DBE9",
        progressColor: "#0056D2",
        cursorColor: "#0056D2",
        cursorWidth: 2,
        height,
        barWidth: 2,
        barGap: 2,
        barRadius: 2,
        normalize: true,
        plugins: [regions, timeline],
      });
      wsRef.current = ws;
      regionsRef.current = regions;

      const onReadyEvt = () => {
        const d = ws.getDuration();
        setDuration(d);
        setIsReady(true);
        onReady?.(d);
      };
      const onPlay = () => setIsPlaying(true);
      const onPause = () => setIsPlaying(false);
      const onTime = (t: number) => setCurrentTime(t);

      ws.on("ready", onReadyEvt);
      ws.on("play", onPlay);
      ws.on("pause", onPause);
      ws.on("finish", onPause);
      ws.on("timeupdate", onTime);

      return () => {
        try {
          ws.destroy();
        } catch {
          /* ignore */
        }
        wsRef.current = null;
        regionsRef.current = null;
        setIsReady(false);
      };
      // height/onReady stable enough; re-init only on url change.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [audioUrl]);

    // Sync markers as thin coloured vertical lines on the waveform — no
    // inline label text (that's what was making the wave area unreadable).
    // Labels live in a separate callout lane below the wave.
    useEffect(() => {
      const regions = regionsRef.current;
      if (!regions || !isReady) return;
      regions.clearRegions();
      for (const m of markers) {
        regions.addRegion({
          start: m.at,
          end: m.at + 0.04,
          color: MARKER_COLOR[m.kind],
          drag: false,
          resize: false,
        });
      }
    }, [markers, isReady]);

    useImperativeHandle(
      ref,
      () => ({
        seek: (seconds: number) => {
          const ws = wsRef.current;
          if (!ws) return;
          const d = ws.getDuration() || 0;
          if (d <= 0) return;
          ws.setTime(Math.max(0, Math.min(seconds, d)));
          void ws.play();
        },
        play: () => void wsRef.current?.play(),
        pause: () => wsRef.current?.pause(),
        playRange: (start: number, end: number) => {
          const ws = wsRef.current;
          if (!ws) return;
          const safeEnd = Math.max(start + 0.3, end);
          // wavesurfer v7 play(start, end) auto-pauses at end. No timeupdate
          // listener required.
          void ws.play(Math.max(0, start), safeEnd);
        },
        getDuration: () => wsRef.current?.getDuration() ?? 0,
      }),
      [],
    );

    const toggle = () => {
      const ws = wsRef.current;
      if (!ws) return;
      if (ws.isPlaying()) ws.pause();
      else void ws.play();
    };

    // Sort markers by time and assign 1-indexed numbers. Pins on the wave
    // are tiny numbered circles; the full label text lives in a footnote
    // list below so long descriptions ("Friendly opening — warmth is clear,
    // sharpen…") don't get truncated and can't overlap.
    const pins = useMemo(() => {
      const sorted = [...markers].sort((a, b) => a.at - b.at);
      return sorted.map((m, i) => ({ ...m, num: i + 1 }));
    }, [markers]);

    const handleCalloutClick = (at: number) => {
      const ws = wsRef.current;
      if (!ws) return;
      const d = ws.getDuration() || 0;
      ws.setTime(Math.max(0, Math.min(at, d)));
      void ws.play();
    };

    return (
      <div className="space-y-2">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={toggle}
            disabled={!isReady}
            aria-label={isPlaying ? "Pause" : "Play"}
            className="flex size-11 shrink-0 items-center justify-center rounded-full bg-[#0056D2] text-white transition-colors hover:bg-[#003E94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0056D2] focus-visible:ring-offset-2 disabled:opacity-50"
          >
            {isPlaying ? (
              <Pause className="size-5" aria-hidden />
            ) : (
              <Play className={cn("size-5 translate-x-[1px]")} aria-hidden />
            )}
          </button>
          <div className="flex-1">
            {/* Hide wavesurfer's default region content overlay — we render
                labels in a separate lane below for legibility. */}
            <style>{`.wavesurfer-region [part="region-content"], .wavesurfer-region > div { display: none !important; }`}</style>
            <div
              ref={containerRef}
              className="overflow-hidden rounded-md bg-[#F6F7F9]"
              style={{ minHeight: height }}
            />
            {/* Numbered pins lane — small numbered circles above the
                timeline, positioned by timestamp. Click to seek + play. */}
            {duration > 0 && pins.length > 0 ? (
              <div className="relative mt-1 h-5">
                {pins.map((p) => {
                  const leftPct = Math.max(
                    0,
                    Math.min(100, (p.at / duration) * 100),
                  );
                  return (
                    <button
                      key={p.num}
                      type="button"
                      onClick={() => handleCalloutClick(p.at)}
                      className="absolute top-0 flex size-5 -translate-x-1/2 items-center justify-center rounded-full text-[10px] font-bold text-white shadow-sm transition-transform hover:scale-110 focus-visible:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0056D2]"
                      style={{
                        left: `${leftPct}%`,
                        backgroundColor: MARKER_COLOR[p.kind],
                      }}
                      title={`${p.num}. ${p.label} · ${formatTime(p.at)}`}
                      aria-label={`Marker ${p.num}: ${p.label} at ${formatTime(p.at)}`}
                    >
                      {p.num}
                    </button>
                  );
                })}
              </div>
            ) : null}
            <div ref={timelineRef} className="mt-1" />
            <div className="mt-1 flex items-center justify-between text-[11px] tabular-nums text-[#6B7280]">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>
        </div>
        {/* Footnote list — full label text, no truncation. Click row to
            jump to that timestamp. Compact two-column grid on wide screens
            so long lists don't push everything down. */}
        {pins.length > 0 ? (
          <ol className="grid gap-1.5 pl-14 sm:grid-cols-2">
            {pins.map((p) => (
              <li key={p.num}>
                <button
                  type="button"
                  onClick={() => handleCalloutClick(p.at)}
                  className="flex w-full items-start gap-2 rounded-md px-2 py-1 text-left transition-colors hover:bg-[#F6F7F9] focus-visible:bg-[#F6F7F9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0056D2]/30"
                >
                  <span
                    className="mt-[2px] flex size-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold text-white"
                    style={{ backgroundColor: MARKER_COLOR[p.kind] }}
                    aria-hidden
                  >
                    {p.num}
                  </span>
                  <span className="flex-1 text-[12px] leading-snug text-[#2D3B45]">
                    {p.label}
                  </span>
                  <span className="shrink-0 text-[11px] tabular-nums text-[#6B7280]">
                    {formatTime(p.at)}
                  </span>
                </button>
              </li>
            ))}
          </ol>
        ) : null}
      </div>
    );
  },
);
