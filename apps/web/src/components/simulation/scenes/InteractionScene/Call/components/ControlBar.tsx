import React from "react";
import { Loader2, Mic, Volume2, VolumeX } from "lucide-react";

import { Button, Flex, Pill, Text, View } from "@instructure/ui";

interface ControlBarProps {
  micStatusLabel: string;
  microphoneState:
    | "idle"
    | "initializing"
    | "listening"
    | "speaking"
    | "processing"
    | "error";
  isMuted: boolean;
  onToggleMute: () => void;
  showTurnCap: boolean;
  limits?: { maxTurns: number; maxDurationSec: number };
  remainingTurns: number;
}

/**
 * Call ControlBar — mic state indicator + waveform + mute toggle in a
 * single tight row at the bottom of the call. InstUI primitives wrap
 * everything except the bespoke waveform animation (no native canvas
 * analog) and the mic-state circle which keeps its CSS keyframes.
 */
export function ControlBar({
  micStatusLabel,
  microphoneState,
  isMuted,
  onToggleMute,
  showTurnCap,
  limits,
  remainingTurns,
}: ControlBarProps) {
  const waveformActive = microphoneState === "speaking";
  const waveformTone =
    microphoneState === "speaking"
      ? "bg-emerald-500"
      : microphoneState === "processing"
        ? "bg-amber-500"
        : microphoneState === "listening"
          ? "bg-sky-500"
          : "bg-slate-300";

  return (
    <View
      as="footer"
      display="block"
      borderWidth="small 0 0 0"
      borderColor="primary"
      padding="x-small 0 0 0"
    >
      <Flex alignItems="center" gap="small" wrap="wrap">
        <Flex.Item shouldGrow shouldShrink>
          <Flex alignItems="center" gap="small">
            <Flex.Item shouldShrink={false}>
              <div className="relative flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white shadow-sm">
                {microphoneState === "processing" ? (
                  <Loader2 className="h-4 w-4 animate-spin text-emerald-500" />
                ) : (
                  <Mic
                    className={`h-4 w-4 transition-colors ${
                      microphoneState === "speaking"
                        ? "text-emerald-500"
                        : microphoneState === "listening"
                          ? "text-sky-500"
                        : microphoneState === "error"
                          ? "text-rose-500"
                          : "text-slate-400"
                    }`}
                  />
                )}
                {waveformActive ? (
                  <span
                    aria-hidden
                    className={`absolute inset-0 rounded-full opacity-20 ${
                      microphoneState === "speaking"
                        ? "bg-emerald-400 animate-ping duration-1000"
                        : microphoneState === "listening"
                          ? "bg-sky-400 animate-pulse"
                          : "bg-amber-300 animate-pulse"
                    }`}
                  />
                ) : null}
              </div>
            </Flex.Item>
            <Flex.Item shouldGrow shouldShrink>
              <Flex alignItems="center" gap="x-small" wrap="no-wrap">
                <Flex.Item shouldGrow shouldShrink>
                  <Text size="small" weight="bold" wrap="break-word">
                    {micStatusLabel}
                  </Text>
                </Flex.Item>
                <Flex.Item shouldShrink={false}>
                  <div
                    aria-hidden
                    className="flex h-4 items-end gap-0.5 opacity-90"
                  >
                    {[0, 1, 2, 3, 4, 5].map((i) => (
                      <div
                        key={i}
                        className={`w-1 rounded-full transition-all duration-150 ${
                          waveformActive
                            ? `${waveformTone} animate-[interaction-waveform-listening_1.15s_ease-in-out_infinite]`
                            : "h-0.5 bg-slate-200"
                        }`}
                        style={{
                          height: waveformActive
                            ? `${10 + ((i % 3) + 1) * 4}px`
                            : "3px",
                          animationDelay: `${i * 0.08}s`,
                          animationDuration:
                            microphoneState === "speaking"
                              ? `${0.7 + i * 0.06}s`
                              : microphoneState === "processing"
                                ? `${1 + i * 0.05}s`
                                : `${1.2 + i * 0.07}s`,
                        }}
                      />
                    ))}
                  </div>
                </Flex.Item>
              </Flex>
            </Flex.Item>
          </Flex>
        </Flex.Item>

        <Flex.Item shouldShrink={false}>
          <Flex alignItems="center" gap="x-small">
            {showTurnCap && limits ? (
              <Flex.Item>
                <Pill>
                  Turns: {remainingTurns}/{limits.maxTurns}
                </Pill>
              </Flex.Item>
            ) : null}
            <Flex.Item>
              <Button
                size="small"
                color={isMuted ? "danger" : "secondary"}
                onClick={onToggleMute}
                renderIcon={
                  isMuted ? (
                    <VolumeX className="h-3.5 w-3.5" aria-hidden />
                  ) : (
                    <Volume2 className="h-3.5 w-3.5" aria-hidden />
                  )
                }
              >
                {isMuted ? "Unmute" : "Mute"}
              </Button>
            </Flex.Item>
          </Flex>
        </Flex.Item>
      </Flex>
    </View>
  );
}
