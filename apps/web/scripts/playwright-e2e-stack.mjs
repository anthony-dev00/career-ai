/**
 * Playwright launches a single webServer process. Starting auth + Next in parallel
 * starves CPU (Turbopack + tsx), so auth often misses its 120s /health deadline.
 * This script boots auth first, waits for /health, then runs Next in the foreground.
 */
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import fs from "node:fs/promises";
import net from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const monorepoRoot = path.resolve(scriptDir, "../..");

// Kill any process already bound to a port so the test stack can start clean.
function freePort(port) {
  try {
    execFileSync("fuser", ["-k", `${port}/tcp`], { stdio: "ignore" });
  } catch {
    // Non-zero exit means nothing was listening — that's fine.
  }
}

/** @type {import("node:child_process").ChildProcess | undefined} */
let authProc;
/** @type {import("node:child_process").ChildProcess | undefined} */
let webProc;

function isPortOpen(host, port) {
  return new Promise((res) => {
    const s = new net.Socket();
    s.setTimeout(2000);
    s.once("connect", () => { s.destroy(); res(true); });
    s.once("timeout", () => { s.destroy(); res(false); });
    s.once("error", () => { s.destroy(); res(false); });
    s.connect(port, host);
  });
}

async function checkTestServices() {
  const [pgOk, redisOk] = await Promise.all([
    isPortOpen("127.0.0.1", 5433),
    isPortOpen("127.0.0.1", 6380),
  ]);
  if (!pgOk || !redisOk) {
    const missing = [!pgOk && "postgres:5433", !redisOk && "redis:6380"]
      .filter(Boolean)
      .join(", ");
    throw new Error(
      `Test services not reachable (${missing}).\n` +
        `Run: docker compose --profile test up -d postgres-test redis-test`,
    );
  }
}

function spawnPnpm(args) {
  return spawn("pnpm", args, {
    cwd: monorepoRoot,
    stdio: "inherit",
    env: process.env,
  });
}

async function cleanNextArtifacts() {
  // Only wipe .next when explicitly requested (CLEAN_NEXT=true) or in CI,
  // where there is no warm cache anyway. Deleting it on every local run forces
  // a full recompile (~60-120s) for no benefit — Next.js reads env vars at
  // runtime, so the cache is safe to reuse across dev/test switches.
  if (!process.env.CI && process.env.CLEAN_NEXT !== "true") return;
  const webDir = path.resolve(monorepoRoot, "apps/web");
  const nextDir = path.join(webDir, ".next");
  await fs.rm(nextDir, { recursive: true, force: true });
}

async function waitForHealth(url, timeoutMs, label = url) {
  const deadline = Date.now() + timeoutMs;
  let lastStatus = null;
  while (Date.now() < deadline) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(2000) });
      if (r.ok) return;
      if (r.status !== lastStatus) {
        const body = await r.text().catch(() => "");
        console.error(`[${label}] returned ${r.status}: ${body}`);
        lastStatus = r.status;
      }
    } catch {
      // ignore connection errors until deadline
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`Timed out after ${timeoutMs}ms waiting for ${label}`);
}

function shutdownChildren() {
  for (const proc of [webProc, authProc]) {
    try { proc?.kill("SIGTERM"); } catch { /* ignore */ }
  }
}

process.on("SIGINT", () => {
  shutdownChildren();
  process.exit(130);
});
process.on("SIGTERM", () => {
  shutdownChildren();
  process.exit(143);
});

await checkTestServices();
freePort(4000);
freePort(3000);
// Give the OS a moment to release the ports before binding again.
await new Promise((r) => setTimeout(r, 1000));

authProc = spawnPnpm(["--filter", "auth", "run", "dev:e2e"]);
authProc.on("error", (err) => {
  console.error(err);
  process.exit(1);
});

await waitForHealth("http://127.0.0.1:4000/health", 240_000);

await cleanNextArtifacts();

webProc = spawnPnpm(["--filter", "web", "run", "dev:e2e"]);
webProc.on("error", (err) => {
  console.error(err);
  shutdownChildren();
  process.exit(1);
});

const [code] = await once(webProc, "exit");
shutdownChildren();
process.exit(code ?? 0);
