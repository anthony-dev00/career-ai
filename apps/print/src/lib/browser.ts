import { chromium, type Browser } from "playwright";

import { logger } from "@/lib/logger";

// Singleton Chromium process shared across all PDF requests. Launching a
// browser costs ~1-2s and ~150MB; doing it per request bottlenecked the
// print API under any concurrent load and starved the container's memory.
// Each request opens its own BrowserContext (isolated cookies + storage)
// off this shared browser, then disposes it.

let browser: Browser | null = null;
let launching: Promise<Browser> | null = null;

const LAUNCH_ARGS = ["--disable-dev-shm-usage", "--font-render-hinting=none"];

async function launchBrowser(): Promise<Browser> {
  const next = await chromium.launch({ headless: true, args: LAUNCH_ARGS });
  next.on("disconnected", () => {
    if (browser === next) {
      logger.warn("Shared chromium browser disconnected; will relaunch on next request");
      browser = null;
    }
  });
  return next;
}

export async function getBrowser(): Promise<Browser> {
  if (browser?.isConnected()) return browser;
  if (launching) return launching;

  launching = launchBrowser()
    .then((next) => {
      browser = next;
      launching = null;
      return next;
    })
    .catch((err) => {
      launching = null;
      throw err;
    });

  return launching;
}

// Fire-and-forget warm-up so the first user request doesn't eat the
// cold-launch latency. Failures are logged but don't crash boot — the
// first real request will retry and surface the underlying error.
export async function prewarmBrowser(): Promise<void> {
  try {
    await getBrowser();
    logger.info("Chromium browser pre-warmed");
  } catch (err) {
    logger.error({ err: String(err) }, "Chromium pre-warm failed");
  }
}
