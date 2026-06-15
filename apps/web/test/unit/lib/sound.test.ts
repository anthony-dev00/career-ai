// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  isUiSoundSuppressed,
  playClick,
  playToggle,
  savePrefs,
  triggerUiClick,
} from "@/lib/sound";

describe("sound UI helpers", () => {
  beforeEach(() => {
    localStorage.clear();
    savePrefs({ muted: false, volume: 0.3 });
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockImplementation((query: string) => ({
        matches: query.includes("prefers-reduced-motion: reduce")
          ? false
          : false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe("isUiSoundSuppressed", () => {
    it("returns false for a normal element", () => {
      const button = document.createElement("button");
      expect(isUiSoundSuppressed(button)).toBe(false);
    });

    it("returns true when data-sound=off is on the element", () => {
      const button = document.createElement("button");
      button.setAttribute("data-sound", "off");
      expect(isUiSoundSuppressed(button)).toBe(true);
    });

    it("returns true when an ancestor has data-sound=off", () => {
      const wrap = document.createElement("div");
      wrap.setAttribute("data-sound", "off");
      const button = document.createElement("button");
      wrap.appendChild(button);
      document.body.appendChild(wrap);
      expect(isUiSoundSuppressed(button)).toBe(true);
      wrap.remove();
    });
  });

  describe("triggerUiClick", () => {
    it("does not throw when muted", () => {
      savePrefs({ muted: true });
      const button = document.createElement("button");
      expect(() => triggerUiClick(button)).not.toThrow();
    });

    it("skips when suppressed", () => {
      const createOscillator = vi.fn();
      const osc = {
        type: "sine",
        connect: vi.fn(),
        frequency: { setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
        start: vi.fn(),
        stop: vi.fn(),
      };
      createOscillator.mockReturnValue(osc);
      vi.stubGlobal(
        "AudioContext",
        vi.fn().mockImplementation(() => ({
          state: "running",
          currentTime: 0,
          destination: {},
          createOscillator,
          createGain: vi.fn().mockReturnValue({
            connect: vi.fn(),
            gain: {
              setValueAtTime: vi.fn(),
              linearRampToValueAtTime: vi.fn(),
            },
          }),
          resume: vi.fn(),
        })),
      );

      const button = document.createElement("button");
      button.setAttribute("data-sound", "off");
      triggerUiClick(button);
      expect(createOscillator).not.toHaveBeenCalled();
    });
  });

  describe("playClick / playToggle", () => {
    it("does not throw when prefers-reduced-motion is set", () => {
      vi.stubGlobal(
        "matchMedia",
        vi.fn().mockImplementation((query: string) => ({
          matches: query.includes("prefers-reduced-motion: reduce"),
          media: query,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        })),
      );
      expect(() => playClick()).not.toThrow();
      expect(() => playToggle(true)).not.toThrow();
    });
  });
});
