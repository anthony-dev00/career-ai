"use client";

import { useEffect, useRef, useState } from "react";

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface OnboardingSpotlightProps {
  /** data-onboarding attribute value to spotlight */
  target: string;
  /** Padding around the target element in px */
  padding?: number;
  /** Border radius of the cutout in px */
  radius?: number;
  /** Called when the overlay (outside the cutout) is clicked */
  onOverlayClick?: () => void;
}

const FALLBACK_RECT: SpotlightRect = { top: 0, left: 0, width: 0, height: 0 };

/**
 * Renders a full-screen dimmed overlay with a transparent cutout positioned
 * over the DOM element that has `data-onboarding="<target>"`.
 *
 * Uses a CSS clip-path polygon so the cutout is a true transparent hole —
 * clicks outside the cutout are captured by the overlay, clicks inside pass
 * through to the underlying element.
 */
export function OnboardingSpotlight({
  target,
  padding = 8,
  radius = 12,
  onOverlayClick,
}: OnboardingSpotlightProps) {
  const [rect, setRect] = useState<SpotlightRect>(FALLBACK_RECT);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    function measure() {
      const el = document.querySelector<HTMLElement>(
        `[data-onboarding="${target}"]`,
      );

      if (!el) {
        setRect(FALLBACK_RECT);
        return;
      }

      const r = el.getBoundingClientRect();
      setRect({
        top: r.top - padding,
        left: r.left - padding,
        width: r.width + padding * 2,
        height: r.height + padding * 2,
      });
    }

    measure();

    // Re-measure on scroll / resize so the cutout tracks correctly
    const scheduleUpdate = () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = requestAnimationFrame(measure);
    };

    window.addEventListener("resize", scheduleUpdate, { passive: true });
    window.addEventListener("scroll", scheduleUpdate, { passive: true, capture: true });

    return () => {
      window.removeEventListener("resize", scheduleUpdate);
      window.removeEventListener("scroll", scheduleUpdate, { capture: true });
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [target, padding]);

  const { top, left, width, height } = rect;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1920;
  const vh = typeof window !== "undefined" ? window.innerHeight : 1080;

  /*
   * Clip-path polygon that cuts a rounded rectangle out of the overlay.
   * We approximate rounded corners with 8-point octagon clipping per corner.
   * For a crisper look we use the SVG clipPath route via an inline <svg> def
   * + CSS clip-path: url(#spotlight-clip) instead.
   */
  const clipId = "spotlight-clip";
  const r = Math.min(radius, width / 2, height / 2);

  // Rectangle path with rounded corners (SVG path)
  const cutoutPath = [
    `M ${left + r},${top}`,
    `H ${left + width - r}`,
    `Q ${left + width},${top} ${left + width},${top + r}`,
    `V ${top + height - r}`,
    `Q ${left + width},${top + height} ${left + width - r},${top + height}`,
    `H ${left + r}`,
    `Q ${left},${top + height} ${left},${top + height - r}`,
    `V ${top + r}`,
    `Q ${left},${top} ${left + r},${top}`,
    "Z",
  ].join(" ");

  // Full screen rect first, then subtract (even-odd fill rule)
  const overlayPath = `M 0,0 H ${vw} V ${vh} H 0 Z`;

  return (
    <>
      {/* SVG clip definition — zero-size, invisible */}
      <svg
        width={0}
        height={0}
        style={{ position: "fixed", top: 0, left: 0, pointerEvents: "none", zIndex: -1 }}
        aria-hidden="true"
      >
        <defs>
          <clipPath id={clipId} clipPathUnits="userSpaceOnUse">
            {/* even-odd: the cutout punches a hole in the overlay rect */}
            <path d={`${overlayPath} ${cutoutPath}`} fillRule="evenodd" />
          </clipPath>
        </defs>
      </svg>

      {/* Dim overlay — clipped to exclude the spotlight cutout */}
      <div
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 49,
          backgroundColor: "rgba(0,0,0,0.6)",
          clipPath: `url(#${clipId})`,
          WebkitClipPath: `url(#${clipId})`,
        }}
        onClick={onOverlayClick}
        aria-hidden="true"
      />

      {/* Highlight ring around the target */}
      {width > 0 && (
        <div
          aria-hidden="true"
          style={{
            position: "fixed",
            top,
            left,
            width,
            height,
            zIndex: 50,
            borderRadius: radius,
            boxShadow: "0 0 0 2px hsl(var(--primary)), 0 0 0 4px hsl(var(--primary) / 0.25)",
            pointerEvents: "none",
          }}
        />
      )}
    </>
  );
}
