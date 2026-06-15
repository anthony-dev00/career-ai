"use client";

import { useCallback, useEffect, useState } from "react";
import { savePrefs } from "@/lib/sound";

interface SoundPrefs {
  muted: boolean;
  volume: number;
}

function readStorage(): SoundPrefs {
  if (typeof window === "undefined") return { muted: false, volume: 0.7 };
  try {
    const raw = localStorage.getItem("thorneai:sound");
    if (raw) return { muted: false, volume: 0.3, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return { muted: false, volume: 0.7 };
}

/**
 * Exposes mute toggle + volume slider state for the settings UI.
 * Persists to localStorage via lib/sound.ts savePrefs.
 */
export function useSoundPrefs() {
  const [prefs, setPrefs] = useState<SoundPrefs>({ muted: false, volume: 0.7 });

  useEffect(() => {
    setPrefs(readStorage());
  }, []);

  const setMuted = useCallback((muted: boolean) => {
    setPrefs((p) => {
      const next = { ...p, muted };
      savePrefs(next);
      return next;
    });
  }, []);

  const setVolume = useCallback((volume: number) => {
    setPrefs((p) => {
      const next = { ...p, volume };
      savePrefs(next);
      return next;
    });
  }, []);

  return { muted: prefs.muted, volume: prefs.volume, setMuted, setVolume };
}
