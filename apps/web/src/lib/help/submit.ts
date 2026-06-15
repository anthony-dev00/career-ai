import { isSentryConfigured, sendSentryFeedback } from "./sentry-feedback";
import { isSlackConfigured, slackPost } from "./slack";
import type { HelpPayload } from "./types";

function featureRequestChannel(): string {
  const id = process.env.SLACK_FEATURE_REQUESTS_CHANNEL;
  if (!id) {
    // Throw the typed config error so the route maps it to 503
    // (service unavailable) instead of the generic 502 downstream
    // failure path used for runtime errors.
    throw new HelpServiceUnavailable("Slack");
  }
  return id;
}

// Slack mrkdwn (their flavor of markdown). `initial_comment` on file
// uploads doesn't accept Block Kit, so we flatten the layout to text
// with light formatting. Same body shape works for plain
// chat.postMessage when there are no attachments.
function formatMrkdwn(payload: HelpPayload, header: string): string {
  return [
    `*${header}: ${payload.title}*`,
    "",
    `*From:* ${payload.submitter.name} <${payload.submitter.email}>`,
    `*User ID:* \`${payload.submitter.id}\``,
    "",
    `*Message:*`,
    payload.message,
    "",
    `_IP: ${payload.submitter.ip} · Source: in-app help_`,
  ].join("\n");
}

export async function submitHelp(payload: HelpPayload): Promise<void> {
  switch (payload.category) {
    case "feature_request": {
      if (!isSlackConfigured()) {
        throw new HelpServiceUnavailable("Slack");
      }
      await slackPost({
        channel: featureRequestChannel(),
        text: formatMrkdwn(payload, "Feature Request"),
        attachments: payload.attachments,
      });
      return;
    }
    case "bug": {
      if (!isSentryConfigured()) {
        throw new HelpServiceUnavailable("Sentry");
      }
      await sendSentryFeedback({
        title: payload.title,
        message: payload.message,
        attachments: payload.attachments,
        submitter: payload.submitter,
      });
      return;
    }
  }
}

export class HelpServiceUnavailable extends Error {
  readonly service: string;
  constructor(service: string) {
    super(`${service} is not configured`);
    this.service = service;
    this.name = "HelpServiceUnavailable";
  }
}
