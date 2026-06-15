import { WebClient } from "@slack/web-api";

import { logger } from "@/lib/logger";

import type { HelpAttachment } from "./types";

interface SlackPostOptions {
  channel: string;
  text: string;
  attachments?: HelpAttachment[];
}

// Channel must be passed as an ID (C…/G…/D…), not a name. We skip
// the `conversations.list` resolver (and the `channels:read` scope
// it demands) by requiring the ID at config time.
const CHANNEL_ID_RE = /^[CGD][A-Z0-9]{8,}$/;

function assertChannelId(channel: string): void {
  if (!CHANNEL_ID_RE.test(channel)) {
    throw new Error(
      `Slack channel must be an ID (C…/G…/D…), got "${channel}". Set SLACK_*_CHANNEL env to the channel ID, not the name.`,
    );
  }
}

let cachedClient: WebClient | null = null;

function client(): WebClient {
  const t = process.env.SLACK_BOT_TOKEN;
  if (!t) throw new Error("SLACK_BOT_TOKEN is not configured");
  if (!cachedClient) cachedClient = new WebClient(t);
  return cachedClient;
}

export async function slackPost(opts: SlackPostOptions): Promise<void> {
  assertChannelId(opts.channel);
  const channelId = opts.channel;
  const attachments = opts.attachments ?? [];
  const c = client();

  // No attachments: plain chat.postMessage.
  if (attachments.length === 0) {
    await c.chat.postMessage({
      channel: channelId,
      text: opts.text,
      unfurl_links: false,
      unfurl_media: false,
      mrkdwn: true,
    });
    return;
  }

  // With attachments: filesUploadV2 wraps the 3-step external upload
  // flow (getUploadURL → POST bytes → completeUpload) and shares the
  // files into the channel as a single message with `initial_comment`
  // as the caption. Images render inline below the caption text —
  // exactly the layout we want.
  //
  // `file_uploads` (plural) is the SDK's batched form. Slack shows
  // all attachments under one message.
  const doUpload = () =>
    c.files.uploadV2({
      channel_id: channelId,
      initial_comment: opts.text,
      file_uploads: attachments.map((f) => ({
        // Buffer is what HelpAttachment carries server-side. SDK
        // accepts Buffer | Stream | string (path). Buffer is the
        // cleanest match given we already have bytes in memory.
        file: f.bytes,
        filename: f.filename,
      })),
    });

  try {
    await doUpload();
  } catch (err) {
    // Self-heal `not_in_channel` once: join the channel, retry. Bot
    // needs `channels:join` scope (public) — already in the standard
    // set we require. Joining a channel the bot has already left
    // returns `already_in_channel` which Slack treats as success.
    const slackError = (err as { data?: { error?: string } })?.data?.error;
    if (slackError === "not_in_channel") {
      try {
        await c.conversations.join({ channel: channelId });
        logger.info(
          { channel: channelId },
          "[help/slack] auto-joined channel after not_in_channel — retrying",
        );
        await doUpload();
        return;
      } catch (joinErr) {
        logger.warn(
          { err: joinErr, channel: channelId },
          "[help/slack] conversations.join failed",
        );
        // fall through to the generic warn path below
      }
    }
    logger.warn(
      { err, channel: channelId, count: attachments.length },
      "[help/slack] uploadV2 failed — falling back to text-only message",
    );
    // Don't lose the report. Post the text without the files.
    await c.chat.postMessage({
      channel: channelId,
      text: opts.text,
      unfurl_links: false,
      unfurl_media: false,
      mrkdwn: true,
    });
  }
}

export function isSlackConfigured(): boolean {
  return !!process.env.SLACK_BOT_TOKEN;
}
