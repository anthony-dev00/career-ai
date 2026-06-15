import { NextResponse } from "next/server";

import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/cache";
import { logger } from "@/lib/logger";
import { getUser } from "@/utils/auth";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Stream server-sent notification events for the authenticated user over an SSE HTTP response.
 *
 * Starts an SSE connection for the caller, immediately emits a "connected" event containing
 * the current unread notification count, forwards Redis-published messages as "notification"
 * events to the client, sends periodic keepalive comments, and cleans up the Redis subscription
 * and timers when the client disconnects or the stream ends.
 *
 * @param request - The incoming Request whose abort signal is used to detect client disconnects
 * @returns An HTTP Response that establishes the SSE stream for the authenticated user, a JSON
 *          401 response when the caller is not authenticated, or an error response if stream
 *          startup fails
 */
export async function GET(request: Request) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const channel = `notifications:${userId}`;

    const unreadCount = await prisma.notification.count({
      where: { userId, isRead: false },
    });

    const subscriber = redis.duplicate();
    const encoder = new TextEncoder();

    let keepaliveTimer: ReturnType<typeof setInterval> | null = null;
    let closeStream: (() => void) | null = null;

    const stream = new ReadableStream<Uint8Array>({
      async start(controller) {
        let closed = false;
        let subscribed = false;
        let abortHandler: (() => void) | null = null;
        let remoteListener: ((ch: string, raw: string) => void) | null = null;

        const close = () => {
          if (closed) return;
          closed = true;
          closeStream = null;
          if (keepaliveTimer) {
            clearInterval(keepaliveTimer);
            keepaliveTimer = null;
          }
          if (abortHandler) {
            request.signal.removeEventListener("abort", abortHandler);
            abortHandler = null;
          }
          if (remoteListener) {
            subscriber.off("message", remoteListener);
            remoteListener = null;
          }
          if (subscribed) {
            void subscriber
              .unsubscribe(channel)
              .catch(() => undefined)
              .finally(() => subscriber.disconnect());
          } else {
            subscriber.disconnect();
          }
        };

        const safeEnqueue = (chunk: Uint8Array) => {
          if (closed) return false;
          try {
            controller.enqueue(chunk);
            return true;
          } catch (error) {
            close();
            if (
              !(
                error instanceof TypeError &&
                error.message.includes("Controller is already closed")
              )
            ) {
              logger.warn(
                { error: String(error) },
                "[notifications/stream] failed to enqueue chunk",
              );
            }
            return false;
          }
        };

        const formatSSE = (event: string, payload: unknown) =>
          `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;

        abortHandler = close;
        request.signal.addEventListener("abort", abortHandler, { once: true });
        closeStream = close;

        if (request.signal.aborted) {
          close();
          return;
        }

        safeEnqueue(
          encoder.encode(formatSSE("connected", { type: "connected", unreadCount })),
        );

        remoteListener = (ch: string, raw: string) => {
          if (ch !== channel) return;
          try {
            const parsed = JSON.parse(raw) as unknown;
            safeEnqueue(encoder.encode(formatSSE("notification", parsed)));
          } catch (err) {
            logger.warn(
              { channel, err: String(err) },
              "[notifications/stream] failed to parse Redis message",
            );
          }
        };
        subscriber.on("message", remoteListener);

        try {
          await (
            subscriber as unknown as { subscribe: (ch: string) => Promise<number> }
          ).subscribe(channel);
          subscribed = true;
        } catch (err) {
          logger.warn(
            { channel, err: String(err) },
            "[notifications/stream] failed to subscribe to Redis channel",
          );
          close();
          try {
            controller.error(err);
          } catch {
            // controller already errored
          }
          return;
        }

        if (closed) return;

        keepaliveTimer = setInterval(() => {
          safeEnqueue(encoder.encode(": keepalive\n\n"));
        }, 25_000);
      },
      cancel() {
        closeStream?.();
      },
    });

    return new Response(stream, {
      headers: {
        "Content-Type": "text/event-stream; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
        Connection: "keep-alive",
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to start notification stream.",
      logTag: "[notifications/stream]",
    });
  }
}
