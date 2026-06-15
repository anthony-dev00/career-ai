"use client";

import { useState } from "react";
import {
  Button as InstButton,
  Heading,
  Modal,
  Text,
  TextInput,
  View,
} from "@instructure/ui";

/**
 * Task 15 (Spec §6.5) — Replace-video dialog.
 *
 * Editors paste a YouTube URL (or 11-char video id) and we POST to the
 * curriculum video-block route. On success, the parent gets the new
 * video metadata via `onApplied` so it can mutate the Plate node
 * in-place (the API only persists the LessonVideoBlock row; updating
 * the Plate node itself is a follow-up but the client can do it now
 * with `editor.tf.setNodes`).
 */

export interface ReplaceVideoResult {
  videoId: string;
  title: string;
  durationSec: number;
  /** YouTube channel id. Threaded end-to-end so the Plate node and its
   *  mirrored `LessonVideoBlock` row both reflect the new publisher. */
  channelId: string;
  channelName: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  lessonId: string;
  plateNodeId: string;
  onApplied: (video: ReplaceVideoResult) => void;
}

const ERROR_MESSAGES: Record<string, string> = {
  invalid_youtube_url:
    "That doesn't look like a YouTube URL. Try a watch link, share link, or 11-character video ID.",
  video_not_found: "We couldn't find that video on YouTube.",
  video_not_embeddable:
    "This video is not embeddable. Pick a different one.",
  video_lacks_captions:
    "This video has no captions. Captions are required.",
  youtube_api_unavailable:
    "YouTube lookup is not configured on this server.",
  youtube_api_failed: "YouTube lookup failed. Try again in a moment.",
  unauthorized: "You're not signed in.",
  forbidden: "You don't have permission to replace videos.",
  lesson_not_found: "Lesson not found.",
  lesson_doc_not_found: "Lesson document not found.",
};

function friendlyError(code: string | undefined, status: number): string {
  if (code && ERROR_MESSAGES[code]) return ERROR_MESSAGES[code];
  return `Replace failed (HTTP ${status}).`;
}

export function ReplaceVideoDialog({
  open,
  onClose,
  lessonId,
  plateNodeId,
  onApplied,
}: Props) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function handleClose() {
    if (busy) return;
    setUrl("");
    setError(null);
    onClose();
  }

  async function submit() {
    if (!url.trim()) {
      setError("Paste a YouTube URL first.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/curriculum/lessons/${encodeURIComponent(lessonId)}/video-block/${encodeURIComponent(plateNodeId)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: url.trim() }),
        },
      );

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {
          error?: string;
        };
        setError(friendlyError(body.error, res.status));
        return;
      }
      const data = (await res.json()) as { video: ReplaceVideoResult };
      onApplied(data.video);
      setUrl("");
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Network error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onDismiss={handleClose}
      size="small"
      label="Replace video"
      shouldCloseOnDocumentClick={!busy}
    >
      <Modal.Header>
        <Heading level="h3">Replace video</Heading>
      </Modal.Header>
      <Modal.Body>
        <View as="div" padding="x-small 0">
          <TextInput
            renderLabel="YouTube URL or video ID"
            value={url}
            onChange={(_, value) => setUrl(value)}
            placeholder="https://www.youtube.com/watch?v=..."
            interaction={busy ? "disabled" : "enabled"}
            messages={error ? [{ text: error, type: "error" }] : []}
          />
          <View as="div" margin="small 0 0 0">
            <Text size="small" color="secondary">
              The video must be public, embeddable, and have captions.
            </Text>
          </View>
        </View>
      </Modal.Body>
      <Modal.Footer>
        <InstButton
          onClick={handleClose}
          margin="0 small 0 0"
          interaction={busy ? "disabled" : "enabled"}
        >
          Cancel
        </InstButton>
        <InstButton
          color="primary"
          onClick={submit}
          interaction={busy ? "disabled" : "enabled"}
        >
          {busy ? "Replacing…" : "Replace"}
        </InstButton>
      </Modal.Footer>
    </Modal>
  );
}
