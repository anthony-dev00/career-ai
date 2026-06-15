import { getSubscriptionToken, subscribe } from "@inngest/realtime";
import { inngestClient } from "@/lib/inngest/client";
import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const KEEPALIVE_INTERVAL_MS = 15_000;
const SUBSCRIPTION_RETRY_DELAYS = [1000, 2000];

export async function GET(request: Request) {
  try {
    await requireAdminPermission(PERMISSIONS.CURRICULUM_MANAGE);
  } catch (error) {
    return apiErrorResponse(error);
  }
  const url = new URL(request.url);
  const workflowId = url.searchParams.get("workflowId");
  const runId = url.searchParams.get("runId");

  if (!workflowId || !runId) {
    return new Response(
      JSON.stringify({ error: "workflowId and runId are required" }),
      { status: 400, headers: { "Content-Type": "application/json" } },
    );
  }

  const encoder = new TextEncoder();
  let keepaliveTimer: ReturnType<typeof setInterval> | null = null;
  let subscription: Awaited<ReturnType<typeof subscribe>> | null = null;

  const stream = new ReadableStream({
    async start(controller) {
      const send = (eventType: string, data: unknown) => {
        try {
          controller.enqueue(
            encoder.encode(
              `event: ${eventType}\ndata: ${JSON.stringify(data)}\n\n`,
            ),
          );
        } catch {
          // Stream already closed
        }
      };

      // Keepalive to prevent connection timeout
      keepaliveTimer = setInterval(() => {
        send("keepalive", { timestamp: Date.now() });
      }, KEEPALIVE_INTERVAL_MS);

      // Subscribe to Inngest realtime events for this workflow run
      let lastError: unknown;
      for (
        let attempt = 0;
        attempt <= SUBSCRIPTION_RETRY_DELAYS.length;
        attempt++
      ) {
        try {
          const token = await getSubscriptionToken(inngestClient, {
            channel: `workflow:${workflowId}:${runId}`,
            topics: ["watch"],
          });

          subscription = await subscribe(token, async (message) => {
            // Extract curriculum events from the Inngest message envelope
            const event = extractCurriculumEvent(message);
            if (event) {
              send("message", event);
            }
          });

          send("message", {
            type: "connected",
            workflowId,
            runId,
            timestamp: Date.now(),
          });
          break;
        } catch (err) {
          lastError = err;
          if (attempt < SUBSCRIPTION_RETRY_DELAYS.length) {
            await new Promise((r) =>
              setTimeout(r, SUBSCRIPTION_RETRY_DELAYS[attempt]),
            );
          }
        }
      }

      if (!subscription) {
        send("error", {
          type: "subscription_failed",
          error:
            lastError instanceof Error
              ? lastError.message
              : "Failed to subscribe to workflow events",
        });
      }

      // Cleanup on client disconnect
      request.signal.addEventListener("abort", () => {
        if (keepaliveTimer) clearInterval(keepaliveTimer);
        subscription?.cancel();
        controller.close();
      });
    },
    cancel() {
      if (keepaliveTimer) clearInterval(keepaliveTimer);
      subscription?.cancel();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive",
    },
  });
}

/**
 * Recursively search the Inngest message envelope for curriculum events.
 * The event data can be nested in various locations depending on the
 * Inngest/Mastra version.
 */
function extractCurriculumEvent(message: unknown): unknown | null {
  if (!message || typeof message !== "object") return null;

  const record = message as Record<string, unknown>;

  // Check if this IS a curriculum event
  if (
    typeof record.type === "string" &&
    record.type.startsWith("curriculum_")
  ) {
    return record;
  }

  // Search nested properties
  for (const key of ["data", "payload", "output", "result", "event", "message"]) {
    if (key in record) {
      const found = extractCurriculumEvent(record[key]);
      if (found) return found;
    }
  }

  return null;
}
