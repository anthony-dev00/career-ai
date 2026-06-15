import { NextRequest, NextResponse } from "next/server";

import {
  createRateLimiter,
  getRateLimitKeyVerified,
} from "@/lib/auth/rate-limit";

// Server-only env — NOT NEXT_PUBLIC. Browser hits same-origin /api/otel-proxy
// which forwards here.
const COLLECTOR_URL = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;

// Tighter cap for browser-emitted spans. The OTel WebTracerProvider batches
// spans every ~5s with default 512 spans/batch; a single span averages
// 1–4 KB serialised, so a 256 KB cap comfortably covers the worst case
// while shutting down amplification attacks. The previous 1 MB cap left
// ~4× headroom we don't need.
const MAX_PAYLOAD_BYTES = 256 * 1024;

// Token bucket scoped to this route. Browser tabs typically POST one batch
// per ~5s, so ~30 req/min/key is generous; an attacker pinning a tab open
// or scripting from a single IP gets capped here before they can amplify
// into Better Stack ingest quotas.
const otlpLimiter = createRateLimiter("otel-proxy/traces", {
  maxTokens: 30,
  windowMs: 60_000,
});

export const runtime = "nodejs"; // forwarding requires fetch with arbitrary content-type, plays nicer in node

export async function POST(req: NextRequest) {
  if (!COLLECTOR_URL) {
    // Quietly fail when the Collector isn't configured (dev / no telemetry backend).
    return NextResponse.json({ ok: true, forwarded: false }, { status: 200 });
  }

  // Per-user / per-device rate limit BEFORE any work. Keeps the upstream
  // collector from being used as an open relay against Better Stack
  // ingestion quotas or as an injection vector against the cost-sink
  // (LLMCostSpanProcessor pulls gen_ai.* attrs from spans into Postgres).
  //
  // Uses the verified-JWT keying strategy so an attacker can't bypass the
  // bucket by minting random unsigned tokens. Falls back to
  // `IP + device-fingerprint` for anonymous traffic so college / office
  // / VPN users on shared NATs get per-device buckets instead of one
  // shared bucket per public IP.
  const rateKey = await getRateLimitKeyVerified(req);
  const rl = await otlpLimiter.check(rateKey);
  if (!rl.allowed) {
    return NextResponse.json(
      { ok: false, reason: "rate_limited" },
      {
        status: 429,
        headers: {
          "retry-after": Math.ceil(rl.retryAfterMs / 1000).toString(),
        },
      },
    );
  }

  // Content-type allowlist.
  const contentType = req.headers.get("content-type") ?? "";
  if (
    !contentType.includes("application/json") &&
    !contentType.includes("application/x-protobuf")
  ) {
    return NextResponse.json(
      { ok: false, reason: "unsupported content-type" },
      { status: 415 },
    );
  }

  const body = await req.arrayBuffer();
  if (body.byteLength > MAX_PAYLOAD_BYTES) {
    return NextResponse.json(
      { ok: false, reason: "payload too large" },
      { status: 413 },
    );
  }

  try {
    const upstream = await fetch(`${COLLECTOR_URL.replace(/\/$/, "")}/v1/traces`, {
      method: "POST",
      headers: { "content-type": contentType },
      body,
    });
    return new NextResponse(upstream.body, { status: upstream.status });
  } catch {
    // Best-effort — telemetry must NEVER block the user.
    return NextResponse.json(
      { ok: false, reason: "upstream error" },
      { status: 502 },
    );
  }
}
