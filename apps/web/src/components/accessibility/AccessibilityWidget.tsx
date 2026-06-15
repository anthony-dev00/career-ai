"use client";
import React, { useState, useEffect, useRef, useCallback } from "react";
import { useAccessibility, AccessibilityState } from "@/hooks/useAccessibility";
import { useMounted } from "@/hooks/use-mounted";
import {
  Accessibility,
  X,
  Type,
  Pause,
  ImageOff,
  Link,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  MousePointer,
  Info,
  Palette,
  RotateCcw,
} from "lucide-react";

type SavedPosition = {
  edge: "left" | "right" | "top" | "bottom";
  offset: number;
};

const POSITION_STORAGE_KEY = "accessibilityWidgetPosition";
const EDGE_MARGIN = 12;

export default function AccessibilityWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [isOversized, setIsOversized] = useState(false);
  const [, setIsVisible] = useState(false);
  const [position, setPosition] = useState<SavedPosition>({
    edge: "right",
    offset: 140,
  });
  const [draggingPosition, setDraggingPosition] = useState<{
    top: number;
    left: number;
  } | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const dragHasMovedRef = useRef(false);
  const latestDragPositionRef = useRef<{ top: number; left: number } | null>(
    null
  );
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const isMounted = useMounted();
  const {
    highContrast: isHighContrastEnabled,
    textSize,
    lineHeight,
    letterSpacing,
    cursorSize,
    saturation,
    hideImages,
    highlightLinks,
    textAlign,
    pauseAnimations,
    dyslexiaFriendly,
    tooltips,
    updateSetting,
    resetSettings,
    applySettings,
  } = useAccessibility();
  const menuHighContrast = false;

  const getButtonSize = useCallback(() => {
    const fallback = isOversized ? 80 : 56;
    return {
      width: buttonRef.current?.offsetWidth ?? fallback,
      height: buttonRef.current?.offsetHeight ?? fallback,
    };
  }, [isOversized]);

  const clampOffset = useCallback((offset: number, axisLength: number, size: number) => {
    const max = axisLength - size - EDGE_MARGIN;
    const safeMax = Math.max(EDGE_MARGIN, max);
    return Math.min(Math.max(offset, EDGE_MARGIN), safeMax);
  }, []);

  const clampPositionToViewport = useCallback(
    (pos: SavedPosition) => {
      if (typeof window === "undefined") return pos;
      const { width, height } = getButtonSize();
      const axisLength =
        pos.edge === "left" || pos.edge === "right"
          ? window.innerHeight
          : window.innerWidth;
      const size = pos.edge === "left" || pos.edge === "right" ? height : width;
      return { ...pos, offset: clampOffset(pos.offset, axisLength, size) };
    },
    [clampOffset, getButtonSize]
  );

  // Apply accessibility settings only after component mounts (client-side only)
  useEffect(() => {
    if (isMounted && typeof window !== "undefined") {
      applySettings();
    }
  }, [isMounted, applySettings]);

  // Always visible - stick to position
  useEffect(() => {
    // Always show the widget, no scroll dependency
    setIsVisible(true);
  }, []);

  // Hydrate stored position
  useEffect(() => {
    if (!isMounted || typeof window === "undefined") return;

    const stored = localStorage.getItem(POSITION_STORAGE_KEY);
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as Partial<SavedPosition>;
        if (
          parsed &&
          (parsed.edge === "left" ||
            parsed.edge === "right" ||
            parsed.edge === "top" ||
            parsed.edge === "bottom") &&
          typeof parsed.offset === "number"
        ) {
          setPosition(clampPositionToViewport(parsed as SavedPosition));
        }
      } catch {
        // ignore bad data
      }
    }
  }, [isMounted, clampPositionToViewport]);

  // Persist position and re-clamp if size changes
  useEffect(() => {
    if (!isMounted || typeof window === "undefined") return;

    const clamped = clampPositionToViewport(position);
    if (clamped.edge !== position.edge || clamped.offset !== position.offset) {
      setPosition(clamped);
      return;
    }

    localStorage.setItem(POSITION_STORAGE_KEY, JSON.stringify(clamped));
  }, [position, isMounted, clampPositionToViewport]);

  // Keep widget inside viewport on resize or size changes
  useEffect(() => {
    if (!isMounted || typeof window === "undefined") return;

    const handleResize = () => {
      setPosition((prev) => clampPositionToViewport(prev));

      const latest = latestDragPositionRef.current;
      if (latest) {
        const { width, height } = getButtonSize();
        updateDragPosition(
          clampOffset(latest.top, window.innerHeight, height),
          clampOffset(latest.left, window.innerWidth, width)
        );
      }
    };

    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [isMounted, isOversized, clampPositionToViewport, getButtonSize, clampOffset]);

  // Keyboard shortcut handler
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey && event.key === "u") {
        event.preventDefault();
        setIsOpen((prev) => !prev);
      }
      if (event.key === "Escape" && isOpen) {
        setIsOpen(false);
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [isOpen]);

  const handleToggle = <K extends keyof AccessibilityState>(
    setting: K,
    value: AccessibilityState[K]
  ) => {
    updateSetting(setting, value);
  };

  // Cycle through text spacing values
  const cycleTextSpacing = () => {
    const spacingValues = [0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3];
    const currentIndex = spacingValues.indexOf(letterSpacing);
    const nextIndex = (currentIndex + 1) % spacingValues.length;
    handleToggle("letterSpacing", spacingValues[nextIndex]);
  };

  // Cycle through cursor sizes
  const cycleCursorSize = () => {
    const cursorSizes: AccessibilityState["cursorSize"][] = [
      "normal",
      "large",
      "extra-large",
    ];
    const currentIndex = cursorSizes.indexOf(cursorSize);
    const nextIndex = (currentIndex + 1) % cursorSizes.length;
    handleToggle("cursorSize", cursorSizes[nextIndex]);
  };

  const incrementValue = <K extends keyof AccessibilityState>(
    setting: K,
    current: number,
    step: number,
    max: number
  ) => {
    const newValue = Math.min(current + step, max);
    updateSetting(setting, newValue as AccessibilityState[K]);
  };

  const decrementValue = <K extends keyof AccessibilityState>(
    setting: K,
    current: number,
    step: number,
    min: number
  ) => {
    const newValue = Math.max(current - step, min);
    updateSetting(setting, newValue as AccessibilityState[K]);
  };

  // Get current spacing display
  const getSpacingDisplay = () => {
    if (letterSpacing === 0) return "Normal";
    if (letterSpacing <= 0.1) return "Tight";
    if (letterSpacing <= 0.2) return "Medium";
    return "Wide";
  };

  // Get current cursor display
  const getCursorDisplay = () => {
    switch (cursorSize) {
      case "normal":
        return "Normal";
      case "large":
        return "Large";
      case "extra-large":
        return "X-Large";
      default:
        return "Normal";
    }
  };

  const getAbsolutePosition = (pos: SavedPosition) => {
    if (typeof window === "undefined") {
      return { top: pos.offset, left: pos.offset };
    }

    const { width, height } = getButtonSize();

    if (pos.edge === "left") {
      return {
        top: clampOffset(pos.offset, window.innerHeight, height),
        left: EDGE_MARGIN,
      };
    }

    if (pos.edge === "right") {
      return {
        top: clampOffset(pos.offset, window.innerHeight, height),
        left: window.innerWidth - width - EDGE_MARGIN,
      };
    }

    if (pos.edge === "top") {
      return {
        top: EDGE_MARGIN,
        left: clampOffset(pos.offset, window.innerWidth, width),
      };
    }

    return {
      top: window.innerHeight - height - EDGE_MARGIN,
      left: clampOffset(pos.offset, window.innerWidth, width),
    };
  };

  const snapToNearestEdge = (top: number, left: number): SavedPosition => {
    if (typeof window === "undefined") {
      return position;
    }

    const { width, height } = getButtonSize();
    const centerX = left + width / 2;
    const centerY = top + height / 2;

    const distLeft = centerX;
    const distRight = window.innerWidth - centerX;
    const distTop = centerY;
    const distBottom = window.innerHeight - centerY;
    const minDist = Math.min(distLeft, distRight, distTop, distBottom);

    if (minDist === distLeft) {
      return clampPositionToViewport({
        edge: "left",
        offset: clampOffset(top, window.innerHeight, height),
      });
    }

    if (minDist === distRight) {
      return clampPositionToViewport({
        edge: "right",
        offset: clampOffset(top, window.innerHeight, height),
      });
    }

    if (minDist === distTop) {
      return clampPositionToViewport({
        edge: "top",
        offset: clampOffset(left, window.innerWidth, width),
      });
    }

    return clampPositionToViewport({
      edge: "bottom",
      offset: clampOffset(left, window.innerWidth, width),
    });
  };

  const updateDragPosition = (top: number, left: number) => {
    const next = { top, left };
    latestDragPositionRef.current = next;
    setDraggingPosition(next);
  };

  const handlePointerDown = (_event: React.PointerEvent<HTMLButtonElement>) => {
    if (!isMounted || typeof window === "undefined") return;

    dragHasMovedRef.current = false;
    const absolutePosition = getAbsolutePosition(position);
    updateDragPosition(absolutePosition.top, absolutePosition.left);
    setIsDragging(true);

    const handleMove = (moveEvent: PointerEvent) => {
      dragHasMovedRef.current = true;
      const { width, height } = getButtonSize();
      const top = clampOffset(
        moveEvent.clientY - height / 2,
        window.innerHeight,
        height
      );
      const left = clampOffset(
        moveEvent.clientX - width / 2,
        window.innerWidth,
        width
      );
      updateDragPosition(top, left);
    };

    const handleUp = () => {
      window.removeEventListener("pointermove", handleMove);
      window.removeEventListener("pointerup", handleUp);
      window.removeEventListener("pointercancel", handleUp);

      const latest = latestDragPositionRef.current;
      if (latest) {
        setPosition(snapToNearestEdge(latest.top, latest.left));
      }

      latestDragPositionRef.current = null;
      setDraggingPosition(null);
      setIsDragging(false);
    };

    window.addEventListener("pointermove", handleMove);
    window.addEventListener("pointerup", handleUp);
    window.addEventListener("pointercancel", handleUp);
  };

  const getPanelStyle = (): React.CSSProperties => {
    if (typeof window === "undefined") {
      return { top: 0, right: "100%", marginRight: 16 };
    }

    const { width, height } = getButtonSize();
    const abs = draggingPosition ?? getAbsolutePosition(position);
    const buttonCenterY = abs.top + height / 2;
    const buttonCenterX = abs.left + width / 2;
    const inTopHalf = buttonCenterY < window.innerHeight / 2;
    const inLeftHalf = buttonCenterX < window.innerWidth / 2;
    const GAP = 16;

    if (position.edge === "left") {
      return inTopHalf
        ? { top: 0, left: "100%", marginLeft: GAP }
        : { bottom: 0, left: "100%", marginLeft: GAP };
    }
    if (position.edge === "right") {
      return inTopHalf
        ? { top: 0, right: "100%", marginRight: GAP }
        : { bottom: 0, right: "100%", marginRight: GAP };
    }
    if (position.edge === "top") {
      return inLeftHalf
        ? { top: "100%", left: 0, marginTop: GAP }
        : { top: "100%", right: 0, marginTop: GAP };
    }
    return inLeftHalf
      ? { bottom: "100%", left: 0, marginBottom: GAP }
      : { bottom: "100%", right: 0, marginBottom: GAP };
  };

  const getContainerStyle = () => {
    if (draggingPosition) {
      return {
        top: draggingPosition.top,
        left: draggingPosition.left,
      };
    }

    if (typeof window === "undefined") {
      return {};
    }

    const absolutePosition = getAbsolutePosition(position);

    if (position.edge === "right") {
      return { top: absolutePosition.top, right: EDGE_MARGIN };
    }

    if (position.edge === "left") {
      return { top: absolutePosition.top, left: EDGE_MARGIN };
    }

    if (position.edge === "top") {
      return { top: EDGE_MARGIN, left: absolutePosition.left };
    }

    return { bottom: EDGE_MARGIN, left: absolutePosition.left };
  };

  // Don't render until mounted to prevent hydration mismatch
  if (!isMounted) {
    return null;
  }

  return (
    <div
      className="fixed z-[99998] pointer-events-none accessibility-menu-ignore-contrast"
      style={{
        ...getContainerStyle(),
        transition: isDragging
          ? "none"
          : "top 0.2s ease, left 0.2s ease, right 0.2s ease, bottom 0.2s ease",
      }}
    >
      <div className="relative pointer-events-auto">
        {/* Floating Toggle Button - Works within sticky container */}
        <button
          ref={buttonRef}
          onPointerDown={handlePointerDown}
          onClick={(event) => {
            if (dragHasMovedRef.current || isDragging) {
              event.preventDefault();
              dragHasMovedRef.current = false;
              return;
            }
            setIsOpen(true);
          }}
          className={`relative z-[99999] transition-all duration-300 flex items-center justify-center focus:outline-none focus:ring-4 focus:ring-blue-300 shadow-xl hover:shadow-2xl ${
            isOversized
              ? "w-16 h-16 sm:w-20 sm:h-20 rounded-2xl"
              : "w-12 h-12 sm:w-14 sm:h-14 rounded-full"
          } ${
            menuHighContrast
              ? "bg-yellow-400 hover:bg-yellow-300 text-black border-2 border-black"
              : "bg-gradient-to-br from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white"
          } ${
            isDragging ? "cursor-grabbing" : "cursor-grab"
          } touch-none opacity-100 translate-y-0`}
          aria-label="Open accessibility menu (CTRL+U)"
          title="Accessibility Menu (CTRL+U)"
        >
          <Accessibility
            className={
              isOversized ? "w-8 h-8 sm:w-10 sm:h-10" : "w-6 h-6 sm:w-7 sm:h-7"
            }
          />
        </button>

        {/* Accessibility Panel - Positioned next to button */}
        {isOpen && (
          <div
            className="absolute w-80 max-w-[90vw] bg-white dark:bg-gray-900 rounded-2xl shadow-2xl border-2 z-[100000] animate-in fade-in zoom-in-95 duration-200 overflow-hidden accessibility-panel-mobile"
            style={{
              ...getPanelStyle(),
              maxHeight: "80vh",
              overflowY: "auto",
            }}
          >
            {/* Header */}
            <div
              className={`px-4 sm:px-6 py-4 sm:py-5 flex items-center justify-between ${
                menuHighContrast
                  ? "bg-yellow-400 text-black"
                  : "bg-gradient-to-r from-blue-600 to-blue-700 text-white"
              }`}
            >
              <div className="flex items-center gap-2 sm:gap-3">
                <Accessibility
                  className={
                    isOversized
                      ? "w-7 h-7 sm:w-8 sm:h-8"
                      : "w-5 h-5 sm:w-6 sm:h-6"
                  }
                />
                <h2
                  className={`font-bold ${
                    isOversized ? "text-lg sm:text-xl" : "text-base sm:text-lg"
                  }`}
                >
                  Accessibility Menu
                </h2>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className={`p-2 rounded-full transition-all duration-200 hover:scale-110 ${
                  menuHighContrast
                    ? "hover:bg-yellow-300 text-black"
                    : "hover:bg-white/20"
                }`}
                aria-label="Close accessibility menu"
              >
                <X
                  className={
                    isOversized
                      ? "w-5 h-5 sm:w-6 sm:h-6"
                      : "w-4 h-4 sm:w-5 sm:h-5"
                  }
                />
              </button>
            </div>

            {/* Content */}
            <div
              className={`px-4 sm:px-6 py-4 sm:py-5 max-h-[70vh] overflow-y-auto ${
                menuHighContrast ? "bg-black" : ""
              }`}
            >
              {/* Oversized Widget Toggle */}
              <div
                className={`flex items-center justify-between mb-4 sm:mb-6 pb-3 sm:pb-4 border-b ${
                  menuHighContrast
                    ? "border-yellow-400"
                    : "border-gray-200 dark:border-gray-700"
                }`}
              >
                <span
                  className={`font-semibold ${
                    isOversized
                      ? "text-base sm:text-lg"
                      : "text-sm sm:text-base"
                  } ${
                    menuHighContrast
                      ? "text-yellow-400"
                      : "text-gray-900 dark:text-gray-100"
                  }`}
                >
                  Oversized Widget
                </span>
                <button
                  onClick={() => setIsOversized(!isOversized)}
                  className={`relative w-12 h-6 sm:w-14 sm:h-7 rounded-full transition-all duration-300 focus:outline-none focus:ring-4 focus:ring-blue-300 ${
                    isOversized
                      ? menuHighContrast
                        ? "bg-yellow-400"
                        : "bg-blue-600"
                      : menuHighContrast
                      ? "bg-gray-700 border border-yellow-400"
                      : "bg-gray-300 dark:bg-gray-600"
                  }`}
                >
                  <div
                    className={`absolute top-0.5 left-0.5 w-5 h-5 sm:w-6 sm:h-6 rounded-full transition-all duration-300 ${
                      isOversized
                        ? "translate-x-6 sm:translate-x-7 bg-white"
                        : "translate-x-0 bg-white"
                    }`}
                  />
                </button>
              </div>

              {/* Main Grid */}
              <div
                className={`grid gap-3 sm:gap-4 ${
                  isOversized ? "grid-cols-1" : "grid-cols-2"
                }`}
              >
                {/* Contrast */}
                <button
                  onClick={() =>
                    handleToggle("highContrast", !isHighContrastEnabled)
                  }
                  className={`p-3 sm:p-4 rounded-xl border-2 transition-all duration-200 hover:scale-105 active:scale-95 ${
                    menuHighContrast
                      ? "border-yellow-400 bg-yellow-400/20 text-yellow-400"
                      : "border-blue-600 bg-blue-50 dark:bg-blue-950 text-blue-600"
                  } ${
                    !menuHighContrast
                      ? "hover:border-blue-700 hover:bg-blue-100 dark:hover:bg-blue-900"
                      : "hover:border-yellow-300 hover:bg-yellow-400/30"
                  }`}
                >
                  <div className="flex flex-col items-center gap-2 sm:gap-3">
                    <div
                      className={`w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center border-2 ${
                        menuHighContrast
                          ? "bg-yellow-400 border-yellow-400"
                          : "bg-gray-900 dark:bg-white border-gray-900 dark:border-white"
                      }`}
                    >
                      <div
                        className={`w-4 h-4 sm:w-5 sm:h-5 rounded-r-full ${
                          menuHighContrast
                            ? "bg-black"
                            : "bg-white dark:bg-gray-900"
                        }`}
                      />
                    </div>
                    <span
                      className={`font-semibold text-xs sm:text-sm ${
                        menuHighContrast ? "text-yellow-400" : "text-current"
                      }`}
                    >
                      Contrast +
                    </span>
                  </div>
                </button>

                {/* Highlight Links */}
                <button
                  onClick={() =>
                    handleToggle("highlightLinks", !highlightLinks)
                  }
                  className={`p-3 sm:p-4 rounded-xl border-2 transition-all duration-200 hover:scale-105 active:scale-95 ${
                    highlightLinks
                      ? menuHighContrast
                        ? "border-yellow-400 bg-yellow-400/20 text-yellow-400"
                        : "border-blue-600 bg-blue-50 dark:bg-blue-950"
                      : menuHighContrast
                      ? "border-gray-600 hover:border-gray-500 text-yellow-400"
                      : "border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600"
                  }`}
                >
                  <div className="flex flex-col items-center gap-2 sm:gap-3">
                    <Link
                      className={`w-8 h-8 sm:w-10 sm:h-10 ${
                        menuHighContrast
                          ? "text-yellow-400"
                          : "text-gray-700 dark:text-gray-300"
                      }`}
                    />
                    <span
                      className={`font-semibold text-xs sm:text-sm ${
                        menuHighContrast
                          ? "text-yellow-400"
                          : "text-gray-900 dark:text-gray-100"
                      }`}
                    >
                      Highlight Links
                    </span>
                  </div>
                </button>

                {/* Bigger Text */}
                <div
                  className={`p-3 sm:p-4 rounded-xl border-2 ${
                    menuHighContrast
                      ? "border-gray-600 text-yellow-400"
                      : "border-gray-200 dark:border-gray-700"
                  }`}
                >
                  <div className="flex flex-col items-center gap-2 sm:gap-3">
                    <div className="flex items-center gap-2 sm:gap-3">
                      <button
                        onClick={() =>
                          decrementValue("textSize", textSize, 10, 100)
                        }
                        className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-all hover:scale-110 active:scale-95 ${
                          menuHighContrast
                            ? "bg-gray-700 text-yellow-400 hover:bg-gray-600 border border-yellow-400"
                            : "bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600"
                        }`}
                        disabled={textSize <= 100}
                      >
                        <span className="text-sm sm:text-lg font-bold">−</span>
                      </button>
                      <Type
                        className={`w-8 h-8 sm:w-10 sm:h-10 ${
                          menuHighContrast
                            ? "text-yellow-400"
                            : "text-gray-700 dark:text-gray-300"
                        }`}
                      />
                      <button
                        onClick={() =>
                          incrementValue("textSize", textSize, 10, 300)
                        }
                        className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-all hover:scale-110 active:scale-95 ${
                          menuHighContrast
                            ? "bg-gray-700 text-yellow-400 hover:bg-gray-600 border border-yellow-400"
                            : "bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600"
                        }`}
                        disabled={textSize >= 300}
                      >
                        <span className="text-sm sm:text-lg font-bold">+</span>
                      </button>
                    </div>
                    <span
                      className={`font-semibold text-xs sm:text-sm ${
                        menuHighContrast
                          ? "text-yellow-400"
                          : "text-gray-900 dark:text-gray-100"
                      }`}
                    >
                      Bigger Text
                    </span>
                    <span
                      className={`text-xs ${
                        menuHighContrast ? "text-gray-300" : "text-gray-500"
                      }`}
                    >
                      {textSize}%
                    </span>
                  </div>
                </div>

                {/* Text Spacing - Cycling */}
                <button
                  onClick={cycleTextSpacing}
                  className={`p-3 sm:p-4 rounded-xl border-2 transition-all duration-200 hover:scale-105 active:scale-95 ${
                    menuHighContrast
                      ? "border-gray-600 hover:border-gray-500 text-yellow-400"
                      : "border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600"
                  }`}
                >
                  <div className="flex flex-col items-center gap-2 sm:gap-3">
                    <div
                      className={`text-lg sm:text-xl font-mono ${
                        menuHighContrast
                          ? "text-yellow-400"
                          : "text-gray-700 dark:text-gray-300"
                      }`}
                      style={{ letterSpacing: `${letterSpacing}em` }}
                    >
                      A A A
                    </div>
                    <span
                      className={`font-semibold text-xs sm:text-sm ${
                        menuHighContrast
                          ? "text-yellow-400"
                          : "text-gray-900 dark:text-gray-100"
                      }`}
                    >
                      Text Spacing
                    </span>
                    <span
                      className={`text-xs ${
                        menuHighContrast ? "text-gray-300" : "text-gray-500"
                      }`}
                    >
                      {getSpacingDisplay()}
                    </span>
                  </div>
                </button>

                {/* Pause Animations */}
                <button
                  onClick={() =>
                    handleToggle("pauseAnimations", !pauseAnimations)
                  }
                  className={`p-3 sm:p-4 rounded-xl border-2 transition-all duration-200 hover:scale-105 active:scale-95 ${
                    pauseAnimations
                      ? menuHighContrast
                        ? "border-yellow-400 bg-yellow-400/20 text-yellow-400"
                        : "border-blue-600 bg-blue-50 dark:bg-blue-950"
                      : menuHighContrast
                      ? "border-gray-600 hover:border-gray-500 text-yellow-400"
                      : "border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600"
                  }`}
                >
                  <div className="flex flex-col items-center gap-2 sm:gap-3">
                    <Pause
                      className={`w-8 h-8 sm:w-10 sm:h-10 ${
                        menuHighContrast
                          ? "text-yellow-400"
                          : "text-gray-700 dark:text-gray-300"
                      }`}
                    />
                    <span
                      className={`font-semibold text-xs sm:text-sm ${
                        menuHighContrast
                          ? "text-yellow-400"
                          : "text-gray-900 dark:text-gray-100"
                      }`}
                    >
                      Pause Animations
                    </span>
                  </div>
                </button>

                {/* Hide Images */}
                <button
                  onClick={() => handleToggle("hideImages", !hideImages)}
                  className={`p-3 sm:p-4 rounded-xl border-2 transition-all duration-200 hover:scale-105 active:scale-95 ${
                    hideImages
                      ? menuHighContrast
                        ? "border-yellow-400 bg-yellow-400/20 text-yellow-400"
                        : "border-blue-600 bg-blue-50 dark:bg-blue-950"
                      : menuHighContrast
                      ? "border-gray-600 hover:border-gray-500 text-yellow-400"
                      : "border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600"
                  }`}
                >
                  <div className="flex flex-col items-center gap-2 sm:gap-3">
                    <ImageOff
                      className={`w-8 h-8 sm:w-10 sm:h-10 ${
                        menuHighContrast
                          ? "text-yellow-400"
                          : "text-gray-700 dark:text-gray-300"
                      }`}
                    />
                    <span
                      className={`font-semibold text-xs sm:text-sm ${
                        menuHighContrast
                          ? "text-yellow-400"
                          : "text-gray-900 dark:text-gray-100"
                      }`}
                    >
                      Hide Images
                    </span>
                  </div>
                </button>

                {/* Dyslexia Friendly */}
                <button
                  onClick={() =>
                    handleToggle("dyslexiaFriendly", !dyslexiaFriendly)
                  }
                  className={`p-3 sm:p-4 rounded-xl border-2 transition-all duration-200 hover:scale-105 active:scale-95 ${
                    dyslexiaFriendly
                      ? menuHighContrast
                        ? "border-yellow-400 bg-yellow-400/20 text-yellow-400"
                        : "border-blue-600 bg-blue-50 dark:bg-blue-950"
                      : menuHighContrast
                      ? "border-gray-600 hover:border-gray-500 text-yellow-400"
                      : "border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600"
                  }`}
                >
                  <div className="flex flex-col items-center gap-2 sm:gap-3">
                    <div
                      className={`text-xl sm:text-2xl font-bold ${
                        menuHighContrast
                          ? "text-yellow-400"
                          : "text-gray-700 dark:text-gray-300"
                      }`}
                    >
                      Df
                    </div>
                    <span
                      className={`font-semibold text-xs sm:text-sm ${
                        menuHighContrast
                          ? "text-yellow-400"
                          : "text-gray-900 dark:text-gray-100"
                      }`}
                    >
                      Dyslexia Friendly
                    </span>
                  </div>
                </button>

                {/* Cursor - Cycling */}
                <button
                  onClick={cycleCursorSize}
                  className={`p-3 sm:p-4 rounded-xl border-2 transition-all duration-200 hover:scale-105 active:scale-95 ${
                    menuHighContrast
                      ? "border-gray-600 hover:border-gray-500 text-yellow-400"
                      : "border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600"
                  }`}
                >
                  <div className="flex flex-col items-center gap-2 sm:gap-3">
                    <div className="relative">
                      <MousePointer
                        className={`transition-all duration-200 ${
                          cursorSize === "normal"
                            ? "w-7 h-7 sm:w-8 sm:h-8"
                            : cursorSize === "large"
                            ? "w-8 h-8 sm:w-10 sm:h-10"
                            : "w-10 h-10 sm:w-12 sm:h-12"
                        } ${
                          menuHighContrast
                            ? "text-yellow-400"
                            : "text-gray-700 dark:text-gray-300"
                        }`}
                      />
                    </div>
                    <span
                      className={`font-semibold text-xs sm:text-sm ${
                        menuHighContrast
                          ? "text-yellow-400"
                          : "text-gray-900 dark:text-gray-100"
                      }`}
                    >
                      Cursor
                    </span>
                    <span
                      className={`text-xs ${
                        menuHighContrast ? "text-gray-300" : "text-gray-500"
                      }`}
                    >
                      {getCursorDisplay()}
                    </span>
                  </div>
                </button>

                {/* Tooltips */}
                <button
                  onClick={() => handleToggle("tooltips", !tooltips)}
                  className={`p-3 sm:p-4 rounded-xl border-2 transition-all duration-200 hover:scale-105 active:scale-95 ${
                    tooltips
                      ? menuHighContrast
                        ? "border-yellow-400 bg-yellow-400/20 text-yellow-400"
                        : "border-blue-600 bg-blue-50 dark:bg-blue-950"
                      : menuHighContrast
                      ? "border-gray-600 hover:border-gray-500 text-yellow-400"
                      : "border-gray-200 dark:border-gray-700 hover:border-gray-300 dark:hover:border-gray-600"
                  }`}
                >
                  <div className="flex flex-col items-center gap-2 sm:gap-3">
                    <Info
                      className={`w-8 h-8 sm:w-10 sm:h-10 ${
                        menuHighContrast
                          ? "text-yellow-400"
                          : "text-gray-700 dark:text-gray-300"
                      }`}
                    />
                    <span
                      className={`font-semibold text-xs sm:text-sm ${
                        menuHighContrast
                          ? "text-yellow-400"
                          : "text-gray-900 dark:text-gray-100"
                      }`}
                    >
                      Tooltips
                    </span>
                  </div>
                </button>

                {/* Line Height */}
                <div
                  className={`p-3 sm:p-4 rounded-xl border-2 ${
                    menuHighContrast
                      ? "border-gray-600 text-yellow-400"
                      : "border-gray-200 dark:border-gray-700"
                  }`}
                >
                  <div className="flex flex-col items-center gap-2 sm:gap-3">
                    <div className="flex items-center gap-2 sm:gap-3">
                      <button
                        onClick={() =>
                          decrementValue("lineHeight", lineHeight, 0.1, 1.0)
                        }
                        className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-all hover:scale-110 active:scale-95 ${
                          menuHighContrast
                            ? "bg-gray-700 text-yellow-400 hover:bg-gray-600 border border-yellow-400"
                            : "bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600"
                        }`}
                        disabled={lineHeight <= 1.0}
                      >
                        <span className="text-sm sm:text-lg font-bold">−</span>
                      </button>
                      <div
                        className={`flex flex-col text-xs sm:text-sm ${
                          menuHighContrast
                            ? "text-yellow-400"
                            : "text-gray-700 dark:text-gray-300"
                        }`}
                        style={{ lineHeight: lineHeight }}
                      >
                        <div>───</div>
                        <div>───</div>
                        <div>───</div>
                      </div>
                      <button
                        onClick={() =>
                          incrementValue("lineHeight", lineHeight, 0.1, 3.0)
                        }
                        className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-all hover:scale-110 active:scale-95 ${
                          menuHighContrast
                            ? "bg-gray-700 text-yellow-400 hover:bg-gray-600 border border-yellow-400"
                            : "bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600"
                        }`}
                        disabled={lineHeight >= 3.0}
                      >
                        <span className="text-sm sm:text-lg font-bold">+</span>
                      </button>
                    </div>
                    <span
                      className={`font-semibold text-xs sm:text-sm ${
                        menuHighContrast
                          ? "text-yellow-400"
                          : "text-gray-900 dark:text-gray-100"
                      }`}
                    >
                      Line Height
                    </span>
                  </div>
                </div>

                {/* Text Align */}
                <div
                  className={`p-3 sm:p-4 rounded-xl border-2 ${
                    menuHighContrast
                      ? "border-gray-600 text-yellow-400"
                      : "border-gray-200 dark:border-gray-700"
                  }`}
                >
                  <div className="flex flex-col items-center gap-2 sm:gap-3">
                    <div className="grid grid-cols-2 gap-1 sm:gap-2">
                      <button
                        onClick={() => handleToggle("textAlign", "left")}
                        className={`p-1.5 sm:p-2 rounded-lg transition-all hover:scale-110 active:scale-95 ${
                          textAlign === "left"
                            ? menuHighContrast
                              ? "bg-yellow-400 text-black"
                              : "bg-blue-100 dark:bg-blue-900"
                            : menuHighContrast
                            ? "hover:bg-gray-700"
                            : "hover:bg-gray-100 dark:hover:bg-gray-800"
                        }`}
                      >
                        <AlignLeft className="w-4 h-4 sm:w-5 sm:h-5" />
                      </button>
                      <button
                        onClick={() => handleToggle("textAlign", "center")}
                        className={`p-1.5 sm:p-2 rounded-lg transition-all hover:scale-110 active:scale-95 ${
                          textAlign === "center"
                            ? menuHighContrast
                              ? "bg-yellow-400 text-black"
                              : "bg-blue-100 dark:bg-blue-900"
                            : menuHighContrast
                            ? "hover:bg-gray-700"
                            : "hover:bg-gray-100 dark:hover:bg-gray-800"
                        }`}
                      >
                        <AlignCenter className="w-4 h-4 sm:w-5 sm:h-5" />
                      </button>
                      <button
                        onClick={() => handleToggle("textAlign", "right")}
                        className={`p-1.5 sm:p-2 rounded-lg transition-all hover:scale-110 active:scale-95 ${
                          textAlign === "right"
                            ? menuHighContrast
                              ? "bg-yellow-400 text-black"
                              : "bg-blue-100 dark:bg-blue-900"
                            : menuHighContrast
                            ? "hover:bg-gray-700"
                            : "hover:bg-gray-100 dark:hover:bg-gray-800"
                        }`}
                      >
                        <AlignRight className="w-4 h-4 sm:w-5 sm:h-5" />
                      </button>
                      <button
                        onClick={() => handleToggle("textAlign", "justify")}
                        className={`p-1.5 sm:p-2 rounded-lg transition-all hover:scale-110 active:scale-95 ${
                          textAlign === "justify"
                            ? menuHighContrast
                              ? "bg-yellow-400 text-black"
                              : "bg-blue-100 dark:bg-blue-900"
                            : menuHighContrast
                            ? "hover:bg-gray-700"
                            : "hover:bg-gray-100 dark:hover:bg-gray-800"
                        }`}
                      >
                        <AlignJustify className="w-4 h-4 sm:w-5 sm:h-5" />
                      </button>
                    </div>
                    <span
                      className={`font-semibold text-xs sm:text-sm ${
                        menuHighContrast
                          ? "text-yellow-400"
                          : "text-gray-900 dark:text-gray-100"
                      }`}
                    >
                      Text Align
                    </span>
                  </div>
                </div>

                {/* Saturation */}
                <div
                  className={`p-3 sm:p-4 rounded-xl border-2 ${
                    menuHighContrast
                      ? "border-gray-600 text-yellow-400"
                      : "border-gray-200 dark:border-gray-700"
                  }`}
                >
                  <div className="flex flex-col items-center gap-2 sm:gap-3">
                    <div className="flex items-center gap-2 sm:gap-3">
                      <button
                        onClick={() =>
                          decrementValue("saturation", saturation, 10, 0)
                        }
                        className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-all hover:scale-110 active:scale-95 ${
                          menuHighContrast
                            ? "bg-gray-700 text-yellow-400 hover:bg-gray-600 border border-yellow-400"
                            : "bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600"
                        }`}
                        disabled={saturation <= 0}
                      >
                        <span className="text-sm sm:text-lg font-bold">−</span>
                      </button>
                      <Palette
                        className={`w-8 h-8 sm:w-10 sm:h-10 ${
                          menuHighContrast
                            ? "text-yellow-400"
                            : "text-gray-700 dark:text-gray-300"
                        }`}
                      />
                      <button
                        onClick={() =>
                          incrementValue("saturation", saturation, 10, 200)
                        }
                        className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-all hover:scale-110 active:scale-95 ${
                          menuHighContrast
                            ? "bg-gray-700 text-yellow-400 hover:bg-gray-600 border border-yellow-400"
                            : "bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600"
                        }`}
                        disabled={saturation >= 200}
                      >
                        <span className="text-sm sm:text-lg font-bold">+</span>
                      </button>
                    </div>
                    <span
                      className={`font-semibold text-xs sm:text-sm ${
                        menuHighContrast
                          ? "text-yellow-400"
                          : "text-gray-900 dark:text-gray-100"
                      }`}
                    >
                      Saturation
                    </span>
                    <span
                      className={`text-xs ${
                        menuHighContrast ? "text-gray-300" : "text-gray-500"
                      }`}
                    >
                      {saturation}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Reset Button */}
              <div
                className={`mt-6 sm:mt-8 pt-4 sm:pt-6 border-t ${
                  menuHighContrast
                    ? "border-yellow-400"
                    : "border-gray-200 dark:border-gray-700"
                }`}
              >
                <button
                  onClick={resetSettings}
                  className={`w-full flex items-center justify-center gap-2 sm:gap-3 px-4 sm:px-6 py-3 sm:py-4 rounded-xl transition-all duration-200 hover:scale-105 active:scale-95 ${
                    menuHighContrast
                      ? "bg-gray-800 text-yellow-400 hover:bg-gray-700 border-2 border-yellow-400"
                      : "bg-gradient-to-r from-gray-100 to-gray-200 dark:from-gray-800 dark:to-gray-700 text-gray-700 dark:text-gray-300 hover:from-gray-200 hover:to-gray-300 dark:hover:from-gray-700 dark:hover:to-gray-600"
                  }`}
                >
                  <RotateCcw
                    className={
                      isOversized
                        ? "w-5 h-5 sm:w-6 sm:h-6"
                        : "w-4 h-4 sm:w-5 sm:h-5"
                    }
                  />
                  <span
                    className={`font-semibold ${
                      isOversized
                        ? "text-base sm:text-lg"
                        : "text-sm sm:text-base"
                    }`}
                  >
                    Reset All Settings
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
