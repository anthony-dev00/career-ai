"use client";

import * as React from "react";
import { toast } from "sonner";
import { Button, ProgressBar, View } from "@instructure/ui";
import { cn } from "@/lib/utils";

interface StepTimerProps {
  /** Duration in minutes */
  durationMinutes: number;
  stepLabel: string;
  /** Called when the timer naturally expires */
  onExpire?: () => void;
  /** Called when the timer is started */
  onStart?: () => void;
  className?: string;
}

function formatTime(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function StepTimer({
  durationMinutes,
  stepLabel,
  onExpire,
  onStart,
  className,
}: StepTimerProps) {
  const totalSeconds = durationMinutes * 60;
  const [secondsLeft, setSecondsLeft] = React.useState(totalSeconds);
  const [isRunning, setIsRunning] = React.useState(false);
  const [hasExpired, setHasExpired] = React.useState(false);
  const intervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null);

  // Pause/resume when tab visibility changes
  React.useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
      } else if (isRunning && !hasExpired) {
        startInterval();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isRunning, hasExpired]);

  function startInterval() {
    if (intervalRef.current) clearInterval(intervalRef.current);
    intervalRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(intervalRef.current!);
          intervalRef.current = null;
          setIsRunning(false);
          setHasExpired(true);
          toast(`⏰ Time's up for "${stepLabel}"`, {
            description: "You can keep going — take the time you need.",
            duration: 6000,
          });
          onExpire?.();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }

  const handleStart = () => {
    if (hasExpired || secondsLeft === 0) return;
    setIsRunning(true);
    onStart?.();
    startInterval();
  };

  const handlePause = () => {
    setIsRunning(false);
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  };

  const handleReset = () => {
    handlePause();
    setSecondsLeft(totalSeconds);
    setHasExpired(false);
    setIsRunning(false);
  };

  // Cleanup on unmount
  React.useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  return (
    <View
      as="div"
      background="secondary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="medium"
      padding="x-small small"
      className={className}
    >
      <div className="flex flex-col gap-1.5">
        {/* Time display + controls */}
        <div className="flex items-center gap-2">
          <span
            className={cn(
              "font-mono text-sm font-medium tabular-nums",
              hasExpired && "text-muted-foreground line-through",
            )}
          >
            {formatTime(secondsLeft)}
          </span>

          {!hasExpired && (
            <>
              {!isRunning ? (
                <Button
                  size="small"
                  color="primary"
                  withBackground={false}
                  onClick={handleStart}
                  interaction={secondsLeft === 0 ? "disabled" : "enabled"}
                >
                  {secondsLeft === totalSeconds ? "Start" : "Resume"}
                </Button>
              ) : (
                <Button
                  size="small"
                  color="secondary"
                  withBackground={false}
                  onClick={handlePause}
                >
                  Pause
                </Button>
              )}
            </>
          )}

          {(isRunning || secondsLeft < totalSeconds) && (
            <Button
              size="small"
              color="secondary"
              withBackground={false}
              onClick={handleReset}
            >
              Reset
            </Button>
          )}

          {hasExpired && (
            <span className="text-xs text-muted-foreground">Time expired</span>
          )}
        </div>

        {/* Progress bar */}
        <ProgressBar
          screenReaderLabel={`Time remaining for ${stepLabel}`}
          valueNow={secondsLeft}
          valueMax={totalSeconds}
          size="x-small"
          color={hasExpired ? "primary-inverse" : "primary"}
          shouldAnimate
        />
      </div>
    </View>
  );
}
