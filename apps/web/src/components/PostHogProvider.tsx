"use client";

import { useEffect } from "react";
import posthog from "posthog-js";
import { publicEnv } from "@/lib/env/public";

let initialized = false;

/**
 * Initializes PostHog from runtime env vars (window.__PUBLIC_ENV__).
 * Renders nothing — just runs the side effect once.
 */
export function PostHogProvider() {
  useEffect(() => {
    if (initialized) return;

    const key = publicEnv("NEXT_PUBLIC_POSTHOG_KEY");
    if (!key || process.env.NODE_ENV !== "production") return;

    const apiHost =
      publicEnv("NEXT_PUBLIC_POSTHOG_API_HOST") ||
      publicEnv("NEXT_PUBLIC_POSTHOG_HOST");

    posthog.init(key, {
      api_host: apiHost,
      defaults: "2026-01-30",
    });

    initialized = true;
  }, []);

  return null;
}
