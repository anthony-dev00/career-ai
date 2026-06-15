let unlockPromise: Promise<void> | null = null;
let isUnlocked = false;
let sharedAudioContext: AudioContext | null = null;

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

/**
 * Attempt to unlock browser audio restrictions by resuming or creating an AudioContext.
 * This should be triggered from a user gesture before trying to autoplay agent speech.
 */
export async function unlockInteractionAudio(): Promise<void> {
  if (typeof window === "undefined") {
    return;
  }

  if (isUnlocked) {
    return;
  }

  if (unlockPromise) {
    return unlockPromise;
  }

  const AudioContextCtor =
    window.AudioContext ?? window.webkitAudioContext ?? null;

  if (!AudioContextCtor) {
    isUnlocked = true;
    return;
  }

  unlockPromise = (async () => {
    try {
      sharedAudioContext =
        sharedAudioContext ?? new AudioContextCtor({ latencyHint: "interactive" });

      if (sharedAudioContext.state === "suspended") {
        await sharedAudioContext.resume().catch(() => undefined);
      }

      // Fire a near-silent buffer to ensure the context is fully unlocked.
      const buffer = sharedAudioContext.createBuffer(1, 1, sharedAudioContext.sampleRate);
      const source = sharedAudioContext.createBufferSource();
      source.buffer = buffer;
      source.connect(sharedAudioContext.destination);
      source.start(0);

      // Clean up the source once it has played the silent buffer.
      source.onended = () => {
        source.disconnect();
      };

      isUnlocked = true;
    } catch {
      isUnlocked = false;
    }
  })()
    .catch(() => undefined)
    .finally(() => {
      unlockPromise = null;
    });

  await unlockPromise;
}

export function getUnlockedAudioContext(): AudioContext | null {
  return sharedAudioContext;
}

