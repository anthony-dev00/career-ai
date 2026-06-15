const STORAGE_KEY = "thorneai:sound";

interface SoundPrefs {
  muted: boolean;
  volume: number; // 0–1
}

function loadPrefs(): SoundPrefs {
  if (typeof window === "undefined") return { muted: false, volume: 0.7 };
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { muted: false, volume: 0.3, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return { muted: false, volume: 0.7 };
}

export function savePrefs(prefs: Partial<SoundPrefs>) {
  if (typeof window === "undefined") return;
  const current = loadPrefs();
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...current, ...prefs }));
}

function shouldMute(): boolean {
  if (typeof window === "undefined") return true;
  if (typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
  return loadPrefs().muted;
}

function masterGain(): number {
  return loadPrefs().volume;
}

let _ctx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (typeof AudioContext === "undefined") return null;
  if (!_ctx || _ctx.state === "closed") {
    _ctx = new AudioContext();
  }
  if (_ctx.state === "suspended") {
    _ctx.resume().catch(() => { /* browser may block until user gesture */ });
  }
  return _ctx;
}

/** Play a single sine-wave tone. */
function tone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  startTime: number,
  duration: number,
  peakGain: number,
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.frequency.setValueAtTime(freqStart, startTime);
  if (freqEnd !== freqStart) {
    osc.frequency.linearRampToValueAtTime(freqEnd, startTime + duration);
  }

  // Smooth envelope: fast attack, fast release
  gain.gain.setValueAtTime(0, startTime);
  gain.gain.linearRampToValueAtTime(peakGain, startTime + 0.01);
  gain.gain.linearRampToValueAtTime(0, startTime + duration);

  osc.start(startTime);
  osc.stop(startTime + duration + 0.02);
}

export function isUiSoundSuppressed(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return target.closest('[data-sound="off"]') !== null;
}

export function playClick() {
  if (shouldMute()) return;
  const ctx = getCtx();
  if (!ctx) return;
  const gain = masterGain() * 0.35;
  tone(ctx, 900, 620, ctx.currentTime + 0.04, 0.08, gain);
}

export function playToggle(checked: boolean) {
  if (shouldMute()) return;
  const ctx = getCtx();
  if (!ctx) return;
  const gain = masterGain() * 0.1;
  const t = ctx.currentTime;
  if (checked) {
    tone(ctx, 720, 980, t, 0.032, gain);
  } else {
    tone(ctx, 980, 720, t, 0.032, gain);
  }
}

/** Play click unless suppressed via `data-sound="off"` on the element or an ancestor. */
export function triggerUiClick(target: EventTarget | null) {
  if (isUiSoundSuppressed(target)) return;
  playClick();
}

export function playRecordStart() {
  if (shouldMute()) return;
  const ctx = getCtx();
  if (!ctx) return;
  const gain = masterGain() * 0.25; // ~-18 dB
  tone(ctx, 440, 880, ctx.currentTime, 0.15, gain);
}

export function playRecordStop() {
  if (shouldMute()) return;
  const ctx = getCtx();
  if (!ctx) return;
  const gain = masterGain() * 0.25;
  tone(ctx, 880, 440, ctx.currentTime, 0.15, gain);
}

export function playScoreReveal() {
  if (shouldMute()) return;
  const ctx = getCtx();
  if (!ctx) return;
  const gain = masterGain() * 0.2; // slightly quieter — reward, not alert
  const notes = [523.25, 659.25, 783.99]; // C5, E5, G5
  const step = 0.08; // 80 ms between note starts
  notes.forEach((freq, i) => {
    tone(ctx, freq, freq, ctx.currentTime + i * step, 0.12, gain);
  });
}


export function playSuccess() {
  if (shouldMute()) return;
  const ctx = getCtx();
  if (!ctx) return;
  const gain = masterGain() * 0.16;
  const notes = [659.25, 783.99, 987.77]; // E5, G5, B5
  const step = 0.07;
  notes.forEach((freq, i) => {
    tone(ctx, freq, freq, ctx.currentTime + i * step, 0.09, gain);
  });
}


export function playAchievement() {
  if (shouldMute()) return;
  const ctx = getCtx();
  if (!ctx) return;
  const gain = masterGain() * 0.18;
  const notes = [523.25, 659.25, 783.99, 880.0, 1046.5]; // C5, E5, G5, A5, C6
  const step = 0.055;
  notes.forEach((freq, i) => {
    tone(ctx, freq, freq, ctx.currentTime + i * step, 0.09, gain);
  });
}

export function playError() {
  if (shouldMute()) return;
  const ctx = getCtx();
  if (!ctx) return;
  const gain = masterGain() * 0.15;
  tone(ctx, 494, 330, ctx.currentTime, 0.18, gain);
}


export function playNotification() {
  if (shouldMute()) return;
  const ctx = getCtx();
  if (!ctx) return;
  const gain = masterGain() * 0.14;
  const t = ctx.currentTime;
  tone(ctx, 783.99, 783.99, t, 0.12, gain);
  tone(ctx, 659.25, 659.25, t + 0.11, 0.12, gain);
}


let _swooshThrottle: ReturnType<typeof setTimeout> | null = null;
export function playSwoosh() {
  if (shouldMute()) return;
  if (_swooshThrottle) return;
  _swooshThrottle = setTimeout(() => { _swooshThrottle = null; }, 100);
  const ctx = getCtx();
  if (!ctx) return;
  const gain = masterGain() * 0.12;
  // Small start offset ensures notes land after any pending AudioContext resume.
  tone(ctx, 250, 480, ctx.currentTime + 0.04, 0.09, gain);
}

export function playUnlock() {
  if (shouldMute()) return;
  const ctx = getCtx();
  if (!ctx) return;
  const gain = masterGain() * 0.18;
  const t = ctx.currentTime;
  tone(ctx, 523.25, 523.25, t,        0.35, gain);
  tone(ctx, 659.25, 659.25, t + 0.08, 0.30, gain);
  tone(ctx, 783.99, 783.99, t + 0.16, 0.25, gain);
  tone(ctx, 1046.5, 1046.5, t + 0.24, 0.22, gain);
}
