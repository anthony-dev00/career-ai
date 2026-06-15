"use client";

import { useEffect, useState } from "react";
import {
  View,
  Img,
  Heading,
  Text,
  Badge,
  IconButton,
  Link,
  IconPlaySolid,
  IconWarningSolid,
} from "@instructure/ui";

export interface MediaEmbedNode {
  type: "media_embed";
  videoId: string;
  /** Original YouTube watch URL — derived from `videoId` by
   *  `postprocessPlateNodes` on the AI side; redundant with `videoId`
   *  but kept on the node for direct linking without re-deriving. */
  url?: string;
  durationSec: number;
  title: string;
  /** YouTube channel id (e.g. `UCx...`). Carried end-to-end from the
   *  MEDIA_EMBED marker so downstream audit/dead-link logic can group by
   *  publisher. Web doesn't render it today but the field is present so
   *  the type matches what `postprocessPlateNodes` actually writes. */
  channelId?: string;
  channelName: string;
  reflectionPrompt: string;
}

interface Props {
  node: MediaEmbedNode;
  iddMode?: boolean;
}

/**
 * MediaEmbedBlock renders a YouTube supplemental video tile inside lesson
 * Plate content. The thumbnail/play state avoids an unnecessary iframe
 * (and its third-party cookies/JS) until the learner explicitly opts in
 * by clicking play. Once playing, we use the `youtube-nocookie` domain
 * with captions hint and minimal chrome.
 */
export function MediaEmbedBlock({ node, iddMode = false }: Props) {
  const [playing, setPlaying] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const minutes = Math.max(1, Math.round(node.durationSec / 60));
  const thumb = `https://i.ytimg.com/vi/${node.videoId}/hqdefault.jpg`;

  // `<iframe onError>` never fires when a YouTube video is deleted /
  // private / geo-blocked / embed-disabled — the YouTube page loads
  // fine, the *content* renders an in-frame error screen the parent
  // can't see. Probe oEmbed once on mount instead: it's quota-free,
  // CORS-friendly, and returns 401/404 for the unavailable cases.
  // Catch swallows transient network failures so a flaky connection
  // doesn't downgrade a healthy video to "unavailable".
  useEffect(() => {
    let cancelled = false;
    const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(
      `https://www.youtube.com/watch?v=${node.videoId}`,
    )}&format=json`;
    // 4 s timeout so the probe doesn't block the user's perceived
    // load — if oEmbed is slow/down, we fall back to the thumbnail
    // and the iframe's own error UI will surface unavailability if
    // the user clicks play.
    fetch(oembedUrl, { signal: AbortSignal.timeout(4_000) })
      .then((res) => {
        if (cancelled) return;
        if (!res.ok) setUnavailable(true);
      })
      .catch(() => {
        // Network blip / timeout — keep showing the thumbnail. If
        // the embed itself can't load, the iframe will render
        // YouTube's own error UI and the student can use the "Open
        // on YouTube" link from there.
      });
    return () => {
      cancelled = true;
    };
  }, [node.videoId]);
  // `autoplay=1` so the click on the thumbnail starts playback in the
  // same gesture — without it the iframe mounts paused and the student
  // has to hit play twice. Paired with `autoplay` in the iframe `allow`
  // attribute so the browser actually honours the request.
  const embed = `https://www.youtube-nocookie.com/embed/${node.videoId}?cc_load_policy=1&modestbranding=1&rel=0&iv_load_policy=3&autoplay=1`;
  const ytWatch = `https://www.youtube.com/watch?v=${node.videoId}`;

  return (
    <View
      as="div"
      borderRadius="medium"
      shadow="resting"
      padding={iddMode ? "large" : "medium"}
      margin="medium 0"
      background="primary"
    >
      <View as="div" position="relative" margin="0 0 small 0">
        {unavailable ? (
          <View
            as="div"
            padding="medium"
            background="secondary"
            borderRadius="medium"
          >
            <Text size="small" color="alert">
              <IconWarningSolid /> Video unavailable.
            </Text>
            <View as="div" margin="x-small 0 0 0">
              <Link href={ytWatch} target="_blank" rel="noopener noreferrer">
                Open on YouTube
              </Link>
            </View>
          </View>
        ) : playing ? (
          <iframe
            src={embed}
            width="100%"
            height="380"
            allow="accelerometer; autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            style={{ border: 0, borderRadius: 8 }}
            title={node.title}
            // No `onError` — `<iframe onError>` doesn't fire for YouTube's
            // in-frame "Video unavailable" screen, only for network-level
            // load failures. Availability is checked via the oEmbed probe
            // on mount (see useEffect above), which catches deleted /
            // private / geo-blocked / embed-disabled cases.
          />
        ) : (
          <View as="div" position="relative">
            {/* The IconButton owns the interactive affordance — keep the
                surrounding wrapper non-interactive so screen readers
                announce a single "Play …" target rather than a
                button-inside-a-button. */}
            <Img
              src={thumb}
              alt={`Thumbnail for ${node.title}`}
              display="block"
              width="100%"
            />
            {/* `insetBlock/InlineStart: 50%` puts the wrapper's top-left
                corner at the thumbnail's centre, which lands the button
                in the lower-right quadrant. Translate by -50% on both
                axes so the button's own centre lines up with the
                thumbnail centre. */}
            <View
              as="div"
              position="absolute"
              insetBlockStart="50%"
              insetInlineStart="50%"
              style={{ transform: "translate(-50%, -50%)" }}
            >
              <IconButton
                screenReaderLabel={`Play ${node.title}`}
                renderIcon={IconPlaySolid}
                size={iddMode ? "large" : "medium"}
                shape="circle"
                color="primary-inverse"
                onClick={() => setPlaying(true)}
              />
            </View>
            <View
              as="div"
              position="absolute"
              insetBlockEnd="0.5rem"
              insetInlineEnd="0.5rem"
            >
              <Badge
                standalone
                variant="primary"
                formatOutput={() => `${minutes} min`}
              />
            </View>
          </View>
        )}
      </View>

      <Heading level={iddMode ? "h3" : "h4"}>{node.title}</Heading>
      <Text size="small" color="secondary">
        {node.channelName} · supplemental
      </Text>

      {node.reflectionPrompt && (
        <View as="div" margin="small 0 0 0">
          <Text
            size={iddMode ? "medium" : "small"}
            lineHeight={iddMode ? "double" : "default"}
            fontStyle="italic"
          >
            After watching, think about: {node.reflectionPrompt}
          </Text>
        </View>
      )}
    </View>
  );
}

export default MediaEmbedBlock;
