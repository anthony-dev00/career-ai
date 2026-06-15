import * as Sentry from "@sentry/nextjs";

import type { HelpAttachment, HelpSubmitter } from "./types";

export function isSentryConfigured(): boolean {
  return !!process.env.SENTRY_DSN;
}

interface SentryFeedbackInput {
  title: string;
  message: string;
  attachments: HelpAttachment[];
  submitter: HelpSubmitter;
}

export async function sendSentryFeedback(
  input: SentryFeedbackInput,
): Promise<void> {
  if (!isSentryConfigured()) throw new Error("SENTRY_DSN is not configured");

  Sentry.withScope((scope) => {
    scope.setUser({
      id: input.submitter.id,
      email: input.submitter.email,
      username: input.submitter.name,
      ip_address: input.submitter.ip,
    });
    scope.setTag("source", "help-page");
    scope.setTag("category", "bug");

    for (const f of input.attachments) {
      // Zero-copy view over the underlying ArrayBuffer slice. Plain
      // `new Uint8Array(buffer)` where `buffer` is a Node Buffer
      // (Uint8Array subclass) triggers the typed-array copy path,
      // doubling memory for the duration of the call. With
      // attachments up to 10 MB × 5, that's worth avoiding.
      scope.addAttachment({
        filename: f.filename,
        data: new Uint8Array(f.bytes.buffer, f.bytes.byteOffset, f.bytes.byteLength),
        contentType: f.contentType || "application/octet-stream",
      });
    }

    Sentry.captureFeedback({
      name: input.submitter.name,
      email: input.submitter.email,
      message: `${input.title}\n\n${input.message}`,
    });
  });

  // captureFeedback queues the envelope; flush so the request handler
  // doesn't return before it actually leaves the process.
  await Sentry.flush(2000);
}
