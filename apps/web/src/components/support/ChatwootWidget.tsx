"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

import type { ChatwootIdentity, ChatwootSDK } from "./types";

declare global {
  interface Window {
    chatwootSettings?: {
      hideMessageBubble?: boolean;
      position?: "left" | "right";
      locale?: string;
      type?: "standard" | "expanded_bubble";
      launcherTitle?: string;
    };
    chatwootSDK?: { run: (opts: { websiteToken: string; baseUrl: string }) => void };
    $chatwoot?: ChatwootSDK;
  }
}

const SCRIPT_ID = "chatwoot-sdk";

// Bubble stays visible on every authed route, /help included.
// Earlier we hid it on /help under the theory that the inline Live
// Chat tile replaces it, but suppressing the bubble there confused
// users — they'd click the tile, the popup opened, then refreshing
// or clicking outside left them with no way to reopen since the
// bubble itself was gone. Always-visible removes that footgun.
function shouldRender(pathname: string | null): boolean {
  if (!pathname) return false;
  return pathname.startsWith("/dashboard");
}

export function ChatwootWidget() {
  const pathname = usePathname();
  const enabled = shouldRender(pathname);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!enabled) return;

    let cancelled = false;
    // Track the `chatwoot:ready` listener at effect scope so the
    // cleanup closure can remove it on unmount. Without this the
    // listener outlives the component and fires `setUser` once after
    // the unmount (bounded to a single call by `{ once: true }`, but
    // still a stale invocation against potentially-mismatched state).
    let readyHandler: (() => void) | null = null;

    async function boot() {
      // 1. Fetch identity (server endpoint signs HMAC + returns config)
      const res = await fetch("/api/chatwoot/identity", {
        credentials: "include",
      });
      if (cancelled) return;
      if (!res.ok) {
        // Log but don't throw — non-/dashboard/help routes still
        // function; the help page surfaces the failure inline.
        const body = (await res.text().catch(() => "")) || res.statusText;
        console.warn(
          `[chatwoot] identity endpoint returned ${res.status}: ${body}`,
        );
        return;
      }
      const cfg = (await res.json()) as ChatwootIdentity;

      // 2. Inject SDK script once. baseUrl is per-tenant; if it ever
      //    changes mid-session, a hard refresh is required anyway.
      if (!document.getElementById(SCRIPT_ID)) {
        window.chatwootSettings = {
          hideMessageBubble: false,
          position: "right",
          type: "standard",
        };
        const s = document.createElement("script");
        s.id = SCRIPT_ID;
        s.src = `${cfg.baseUrl}/packs/js/sdk.js`;
        s.async = true;
        s.defer = true;
        s.onload = () => {
          if (!window.chatwootSDK) {
            console.error(
              "[chatwoot] sdk.js loaded but window.chatwootSDK is missing — wrong baseUrl?",
            );
            return;
          }
          window.chatwootSDK.run({
            websiteToken: cfg.websiteToken,
            baseUrl: cfg.baseUrl,
          });
        };
        s.onerror = () => {
          console.error(
            `[chatwoot] failed to load ${s.src}. Ad blocker, CSP, or wrong CHATWOOT_BASE_URL?`,
          );
        };
        document.head.appendChild(s);
      }

      // 3. Wait for SDK ready event, then identify. `chatwoot:ready`
      //    fires once per page load after the iframe mounts. The
      //    cancelled-check + cleanup unregister covers the case
      //    where the component unmounts between SDK boot and ready.
      if (window.$chatwoot) {
        window.$chatwoot.setUser(cfg.identifier, {
          name: cfg.name,
          email: cfg.email,
          identifier_hash: cfg.identifierHash,
        });
        return;
      }
      readyHandler = () => {
        if (cancelled) return;
        window.$chatwoot?.setUser(cfg.identifier, {
          name: cfg.name,
          email: cfg.email,
          identifier_hash: cfg.identifierHash,
        });
      };
      window.addEventListener("chatwoot:ready", readyHandler, { once: true });
    }

    boot().catch((err) => {
      console.warn("[chatwoot] boot failed", err);
    });

    return () => {
      cancelled = true;
      if (readyHandler) {
        window.removeEventListener("chatwoot:ready", readyHandler);
        readyHandler = null;
      }
    };
  }, [enabled]);

  // Cleanup: a previous build hid the bubble on /help via an injected
  // <style> tag. Remove it so cached pages don't keep the bubble
  // hidden after this change ships. Safe to run unconditionally.
  useEffect(() => {
    const stale = document.getElementById("chatwoot-visibility-style");
    if (stale) stale.remove();
  }, []);

  return null;
}
