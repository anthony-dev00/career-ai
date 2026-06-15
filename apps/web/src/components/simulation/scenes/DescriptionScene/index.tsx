"use client";

/**
 * DescriptionScene — the "briefing card" of the simulation.
 *
 * Renders the Markdoc-formatted briefing for a scene, plus a "Play aloud"
 * affordance backed by the Web Speech API and a "Got it" CTA to advance
 * to the next scene.
 *
 * InstUI compositions used:
 *   - IconButton + Tooltip for the speaker toggle
 *   - View for the reading column chrome
 *   - Button for the "Got it" advance
 *
 * Accessibility:
 *   - Speech state is announced via aria-live
 *   - Read-time estimate sits in the header so kids know what they're committing to
 *   - Skip link jumps past the briefing prose to the advance CTA
 */

import Markdoc from "@markdoc/markdoc";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Volume2, VolumeX, Clock3 } from "lucide-react";
import {
  Button,
  Heading,
  IconButton,
  ScreenReaderContent,
  Tooltip,
  View,
} from "@instructure/ui";

import { descriptionMarkdocComponents } from "@/components/markdoc/DescriptionComponents";
import { descriptionMarkdocConfig } from "@/lib/markdoc/description-config";
import { normalizeDescriptionMarkdown } from "@/lib/markdoc/normalize";

export type DescriptionSceneProps = {
  markdown: string;
  title?: string | null;
  /** Called when the kid clicks "Got it — start the work". */
  onAdvance?: () => void;
  /** Label for the advance CTA. Defaults to "Got it — start the work". */
  advanceLabel?: string;
};

const WORDS_PER_MINUTE = 220;

function stripMarkdown(md: string): string {
  // Strip code fences, inline code, Markdoc tags, image/link wrappers, headings,
  // and emphasis markers. The remaining plain-text feeds both the read-time
  // estimate and the speech-synthesis narration.
  let txt = md.replace(/```[\s\S]*?```/g, "");
  txt = txt.replace(/`[^`]*`/g, "");
  txt = txt.replace(/\{%\s*\/?[^%]*%\}/g, " ");
  txt = txt.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1");
  txt = txt.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
  txt = txt.replace(/^#{1,6}\s*/gm, "");
  txt = txt.replace(/[*_~>#-]+/g, "");
  txt = txt.replace(/\s+/g, " ").trim();
  return txt;
}

function estimateReadTime(plainText: string): { words: number; minutes: number } {
  const words = plainText.split(/\s+/).filter(Boolean).length;
  const minutes = Math.max(1, Math.round(words / WORDS_PER_MINUTE));
  return { words, minutes };
}

export const DescriptionScene = ({
  markdown,
  title,
  onAdvance,
  advanceLabel = "Got it — start the work",
}: DescriptionSceneProps): React.JSX.Element => {
  const normalizedMarkdown = useMemo(
    () => normalizeDescriptionMarkdown(markdown),
    [markdown],
  );
  const narration = useMemo(
    () => stripMarkdown(normalizedMarkdown),
    [normalizedMarkdown],
  );
  const { minutes } = useMemo(() => estimateReadTime(narration), [narration]);

  // Many briefings author their own H1 as the first line of the markdoc,
  // which duplicates the scene title prop. Suppress the prop title when
  // the body already opens with a matching heading so the page shows one
  // headline, not two.
  const bodyOpensWithSameTitle = useMemo(() => {
    if (!title) return false;
    const firstHeading = normalizedMarkdown
      .split("\n")
      .map((line) => line.trim())
      .find((line) => /^#{1,3}\s+/.test(line));
    if (!firstHeading) return false;
    const stripped = firstHeading.replace(/^#{1,3}\s+/, "").trim();
    return stripped.toLowerCase() === title.trim().toLowerCase();
  }, [normalizedMarkdown, title]);

  const renderTitle = title && !bodyOpensWithSameTitle ? title : null;

  const [speechSupported, setSpeechSupported] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  const renderedContent = useMemo(() => {
    try {
      const ast = Markdoc.parse(normalizedMarkdown);
      const content = Markdoc.transform(ast, descriptionMarkdocConfig);
      return Markdoc.renderers.react(content, React, {
        components: descriptionMarkdocComponents,
      });
    } catch {
      return null;
    }
  }, [normalizedMarkdown]);

  useEffect(() => {
    return () => {
      if (typeof window !== "undefined") {
        window.speechSynthesis?.cancel();
      }
    };
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setSpeechSupported("speechSynthesis" in window);
  }, []);

  useEffect(() => {
    if (!narration && isSpeaking && speechSupported) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    }
  }, [narration, isSpeaking, speechSupported]);

  const handleSpeechToggle = useCallback(() => {
    if (!speechSupported || !narration) return;
    const synth = window.speechSynthesis;
    if (isSpeaking) {
      synth.cancel();
      setIsSpeaking(false);
      return;
    }
    const utterance = new SpeechSynthesisUtterance(narration);
    utterance.rate = 0.95;
    utterance.pitch = 1;
    utterance.onend = () => setIsSpeaking(false);
    utterance.onerror = () => setIsSpeaking(false);
    utteranceRef.current = utterance;
    synth.cancel();
    synth.speak(utterance);
    setIsSpeaking(true);
  }, [speechSupported, narration, isSpeaking]);

  const speakerTooltip = isSpeaking ? "Stop reading aloud" : "Read aloud";
  const speakerLabel = isSpeaking ? "Stop reading aloud" : "Read this aloud";

  return (
    <section className="flex h-full w-full flex-col bg-background">
      {/* Skip link for keyboard users — jumps past the prose to the CTA */}
      {onAdvance ? (
        <a
          href="#description-advance"
          className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:text-[13px] focus:font-semibold focus:text-[#2D3B45] focus:shadow"
        >
          Skip to the start-work button
        </a>
      ) : null}

      <div className="flex-1 overflow-y-auto w-full">
        <View
          as="article"
          display="block"
          maxWidth="48rem"
          margin="0 auto"
          padding="medium small"
        >
          {/* Header row — title + meta (read time, speaker).
              When the body already opens with the same heading, suppress
              the prop title to avoid duplicate H1s. */}
          <header className="mb-5 space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="min-w-0">
                {renderTitle ? (
                  <Heading level="h1" variant="titlePageDesktop">
                    {renderTitle}
                  </Heading>
                ) : null}
                <p className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground">
                  <Clock3 className="size-3.5" aria-hidden />
                  {minutes === 1 ? "1 min read" : `${minutes} min read`}
                </p>
              </div>
              {speechSupported && narration ? (
                <Tooltip renderTip={speakerTooltip} placement="bottom">
                  <IconButton
                    onClick={handleSpeechToggle}
                    screenReaderLabel={speakerLabel}
                    color={isSpeaking ? "danger" : "primary"}
                    shape="circle"
                    size="small"
                    aria-pressed={isSpeaking}
                  >
                    {isSpeaking ? (
                      <VolumeX className="size-4" aria-hidden />
                    ) : (
                      <Volume2 className="size-4" aria-hidden />
                    )}
                  </IconButton>
                </Tooltip>
              ) : null}
            </div>
          </header>

          {/* Live region for speech state */}
          <ScreenReaderContent>
            <span aria-live="polite">
              {isSpeaking
                ? "Reading the briefing aloud."
                : "Briefing narration stopped."}
            </span>
          </ScreenReaderContent>

          {/* Prose */}
          <div className="w-full text-foreground">
            {renderedContent ?? (
              <p className="text-sm text-muted-foreground">
                We couldn&apos;t render this description. Please regenerate the
                scene.
              </p>
            )}
          </div>

          {/* Advance CTA — only when caller provides onAdvance */}
          {onAdvance ? (
            <div
              id="description-advance"
              className="mt-6 flex justify-end border-t border-[#C7CDD1] pt-4"
            >
              <Button color="primary" onClick={onAdvance}>
                {advanceLabel}
              </Button>
            </div>
          ) : null}
        </View>
      </div>
    </section>
  );
};

export default DescriptionScene;
