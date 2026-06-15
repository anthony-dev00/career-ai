"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

import { useSession } from "@/lib/auth/client";

/**
 * Reads the better-auth session client-side and attaches user identity to the
 * active Sentry scope. Mounted in root layout near <PostHogProvider />.
 *
 * Server-side identity is set in the Next.js middleware (src/middleware.ts);
 * this covers browser-only errors (React render errors, client-side fetch
 * failures) where middleware doesn't run.
 *
 * Renders nothing.
 */
export function SentryUserProvider() {
  const { data, status } = useSession();

  useEffect(() => {
    // Wait until the session check resolves so we don't blow away an
    // existing Sentry user with a transient null during the loading window.
    if (status === "loading") return;

    if (status === "authenticated" && data?.user) {
      Sentry.setUser({
        id: data.user.id,
        email: data.user.email ?? undefined,
        username: data.user.name ?? undefined,
        // organizationId is custom — surfaced as a tag-like extra so Sentry's
        // search picks it up without colliding with reserved User fields.
        ...(data.user.organizationId
          ? { organization_id: data.user.organizationId }
          : {}),
      });
    } else {
      // Unauthenticated: clear any stale identity (e.g. after sign-out).
      Sentry.setUser(null);
    }
  }, [data, status]);

  return null;
}
