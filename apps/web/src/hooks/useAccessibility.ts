"use client";
import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface AccessibilityState {
  // Visual adjustments
  highContrast: boolean;
  darkMode: boolean;
  textSize: number; // 100-300%
  fontFamily: "default" | "dyslexia" | "sans-serif" | "serif";
  lineHeight: number; // 1.0-3.0
  letterSpacing: number; // 0-0.3em
  wordSpacing: number; // 0-0.5em
  cursorSize: "normal" | "large" | "extra-large";
  saturation: number; // 0-200%
  textAlign: "left" | "center" | "right" | "justify";

  // Content modifications
  hideImages: boolean;
  highlightLinks: boolean;

  // Cognitive support
  dyslexiaFriendly: boolean;
  pauseAnimations: boolean;

  // Enhanced features
  tooltips: boolean;
}

interface AccessibilityStore extends AccessibilityState {
  updateSetting: <K extends keyof AccessibilityState>(
    key: K,
    value: AccessibilityState[K]
  ) => void;
  resetSettings: () => void;
  applySettings: () => void;
}

const defaultSettings: AccessibilityState = {
  highContrast: false,
  darkMode: false,
  textSize: 100,
  fontFamily: "default",
  lineHeight: 1.5,
  letterSpacing: 0,
  wordSpacing: 0,
  cursorSize: "normal",
  saturation: 100,
  textAlign: "left",
  hideImages: false,
  highlightLinks: false,
  dyslexiaFriendly: false,
  pauseAnimations: false,
  tooltips: false,
};

export const useAccessibility = create<AccessibilityStore>()(
  persist(
    (set, get) => ({
      ...defaultSettings,
      updateSetting: (key, value) => {
        set({ [key]: value });
        // Apply settings immediately after update (only on client)
        if (typeof window !== "undefined") {
          setTimeout(() => get().applySettings(), 0);
        }
      },
      resetSettings: () => {
        set(defaultSettings);
        if (typeof window !== "undefined") {
          setTimeout(() => get().applySettings(), 0);
        }
      },
      applySettings: () => {
        if (typeof window === "undefined") return;

        const state = get();
        applyAccessibilitySettings(state);
      },
    }),
    {
      name: "accessibility-settings",
      version: 1,
      migrate: (persistedState: unknown, version: number) => {
        // Handle version migrations if needed
        if (version === 0) {
          // Migrate from v0 to v1 - ensure all new properties exist
          return {
            ...defaultSettings,
            ...(persistedState as Partial<AccessibilityState>),
          };
        }
        return persistedState as AccessibilityState;
      },
    }
  )
);

// Apply settings to document
function applyAccessibilitySettings(settings: AccessibilityState) {
  if (typeof window === "undefined") return;

  const root = document.documentElement;
  const body = document.body;

  // Remove all existing accessibility classes
  const existingClasses = Array.from(root.classList).filter((cls) =>
    cls.startsWith("accessibility-")
  );
  root.classList.remove(...existingClasses);

  const existingBodyClasses = Array.from(body.classList).filter((cls) =>
    cls.startsWith("accessibility-")
  );
  body.classList.remove(...existingBodyClasses);

  // Apply base accessibility class
  root.classList.add("accessibility-enabled");
  body.classList.add("accessibility-enabled");

  // CSS Custom Properties for dynamic styling
  root.style.setProperty("--accessibility-text-size", `${settings.textSize}%`);
  root.style.setProperty(
    "--accessibility-line-height",
    settings.lineHeight.toString()
  );
  root.style.setProperty(
    "--accessibility-letter-spacing",
    `${settings.letterSpacing}em`
  );
  root.style.setProperty(
    "--accessibility-word-spacing",
    `${settings.wordSpacing}em`
  );
  root.style.setProperty("--accessibility-text-align", settings.textAlign);
  root.style.setProperty(
    "--accessibility-saturation",
    `${settings.saturation}%`
  );

  if (settings.saturation !== 100) {
    root.style.filter = `saturate(${settings.saturation}%)`;
    body.style.filter = `saturate(${settings.saturation}%)`;
  } else {
    root.style.removeProperty("filter");
    body.style.removeProperty("filter");
  }

  // Apply CSS classes based on settings
  if (settings.highContrast) {
    root.classList.add("accessibility-high-contrast");
    body.classList.add("accessibility-high-contrast");
  }

  if (settings.darkMode) {
    root.classList.add("accessibility-dark-mode");
    body.classList.add("accessibility-dark-mode");
  }

  if (settings.dyslexiaFriendly) {
    root.classList.add("accessibility-dyslexia-friendly");
    body.classList.add("accessibility-dyslexia-friendly");
  }

  if (settings.pauseAnimations) {
    root.classList.add("accessibility-pause-animations");
    body.classList.add("accessibility-pause-animations");
  }

  if (settings.hideImages) {
    root.classList.add("accessibility-hide-images");
    body.classList.add("accessibility-hide-images");
  }

  if (settings.highlightLinks) {
    root.classList.add("accessibility-highlight-links");
    body.classList.add("accessibility-highlight-links");
  }

  if (settings.tooltips) {
    root.classList.add("accessibility-tooltips");
    body.classList.add("accessibility-tooltips");
  }

  // Apply cursor size
  const cursorClass = `accessibility-cursor-${settings.cursorSize}`;
  root.classList.add(cursorClass);
  body.classList.add(cursorClass);

  // Apply font family
  if (settings.fontFamily !== "default") {
    root.style.setProperty(
      "--accessibility-font-family",
      getFontFamily(settings.fontFamily)
    );
  } else {
    root.style.removeProperty("--accessibility-font-family");
  }

  // Announce changes to screen readers
  announceAccessibilityChange(settings);
}

function getFontFamily(family: string): string {
  switch (family) {
    case "dyslexia":
      return 'OpenDyslexic, "Comic Sans MS", cursive';
    case "sans-serif":
      return "Arial, Helvetica, sans-serif";
    case "serif":
      return 'Georgia, "Times New Roman", serif';
    default:
      return "inherit";
  }
}

function announceAccessibilityChange(settings: AccessibilityState) {
  // Create or update live region for screen reader announcements
  let liveRegion = document.getElementById("accessibility-live-region");

  if (!liveRegion) {
    liveRegion = document.createElement("div");
    liveRegion.id = "accessibility-live-region";
    liveRegion.setAttribute("aria-live", "polite");
    liveRegion.setAttribute("aria-atomic", "true");
    liveRegion.className = "sr-only";
    document.body.appendChild(liveRegion);
  }

  // Clear previous announcement
  liveRegion.textContent = "";

  // Announce significant changes
  const announcements: string[] = [];

  if (settings.highContrast) {
    announcements.push("High contrast mode enabled");
  }

  if (settings.textSize !== 100) {
    announcements.push(`Text size set to ${settings.textSize}%`);
  }

  if (settings.dyslexiaFriendly) {
    announcements.push("Dyslexia friendly font enabled");
  }

  if (settings.pauseAnimations) {
    announcements.push("Animations paused");
  }

  if (announcements.length > 0) {
    setTimeout(() => {
      liveRegion!.textContent = announcements.join(", ");
    }, 100);
  }
}
