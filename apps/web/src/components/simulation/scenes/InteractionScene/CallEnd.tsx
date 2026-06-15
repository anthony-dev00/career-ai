import React, { useEffect, useMemo, useRef } from "react";
import { CheckCircle2, Circle, Clock, Headphones } from "lucide-react";
import { motion } from "framer-motion";

import {
  Avatar,
  Flex,
  Heading,
  Pill,
  Text,
  View,
} from "@instructure/ui";
import type {
  ConversationMessage,
  ObjectiveProgress,
} from "@/components/simulation/scenes/InteractionScene/Call/types";
import type { InteractionSceneObjective } from "@/types/interactions";

interface PersonaSummary {
  name: string;
  role?: string;
  style?: string;
}

interface CallEndProps {
  persona: PersonaSummary;
  briefing: {
    opening: string;
    summary?: string;
    setting?: string;
  };
  objectives: InteractionSceneObjective[];
  objectiveProgress: ObjectiveProgress;
  summary: string;
  completionReason: string;
  score?: number;
  turnsTaken: number;
  durationSec: number;
  transcript: ConversationMessage[];
  hasNextScene: boolean;
  onNext?: () => void;
}

const formatDuration = (seconds: number) => {
  const safeSeconds = Math.max(0, Math.round(seconds));
  const mins = Math.floor(safeSeconds / 60);
  const secs = safeSeconds % 60;
  return `${mins}m ${secs.toString().padStart(2, "0")}s`;
};

/**
 * Post-call summary. Pure InstUI chrome:
 *   - top hero with persona Avatar + Heading + status pills
 *   - left rail: written summary + objective checklist (View + Pill)
 *   - right rail: locked transcript playback (chat bubbles still custom)
 *
 * Bubble styling matches the live TranscriptList so the visual continues
 * read as "the same conversation" but in read-only review mode.
 */
export function CallEnd({
  persona,
  briefing,
  objectives,
  objectiveProgress,
  summary,
  completionReason,
  turnsTaken,
  durationSec,
  transcript,
  hasNextScene,
  onNext: _onNext,
}: CallEndProps) {
  const orderedTranscript = useMemo(
    () =>
      [...transcript].sort(
        (a, b) =>
          a.turnSequence - b.turnSequence ||
          (a.speaker === b.speaker
            ? 0
            : a.speaker === "user"
              ? -1
              : 1) ||
          a.timestamp - b.timestamp ||
          a.id.localeCompare(b.id),
      ),
    [transcript],
  );
  const transcriptViewportRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!transcriptViewportRef.current) {
      return;
    }
    const viewport = transcriptViewportRef.current;
    requestAnimationFrame(() => {
      viewport.scrollTo({
        top: viewport.scrollHeight,
        behavior: "auto",
      });
    });
  }, [orderedTranscript]);
  const objectiveList = useMemo(
    () =>
      objectives.map((objective, index) => {
        const entryKey =
          objective.id ?? objective.label ?? `objective-${index}`;
        return {
          entryKey,
          data: objective,
          status: objectiveProgress[entryKey]?.status ?? "pending",
        };
      }),
    [objectiveProgress, objectives],
  );

  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex h-full min-h-0 w-full flex-col gap-3 p-3"
    >
      {/* Hero */}
      <View
        as="header"
        display="block"
        background="primary"
        borderRadius="large"
        borderWidth="small"
        borderColor="primary"
        padding="medium"
        shadow="resting"
        textAlign="center"
      >
        <Flex direction="column" alignItems="center" gap="x-small">
          <Flex.Item>
            <Avatar
              name={persona.name}
              src="/images/avatars/simulation-generic-avatar.svg"
              size="medium"
              alt={`${persona.name} avatar`}
            />
          </Flex.Item>
          <Flex.Item>
            <Text
              transform="uppercase"
              weight="bold"
              size="x-small"
              color="success"
            >
              Conversation complete
            </Text>
          </Flex.Item>
          <Flex.Item>
            <Heading level="h2" variant="titleCardLarge">
              {persona.name}
            </Heading>
          </Flex.Item>
          {briefing.opening ? (
            <Flex.Item>
              <Text color="secondary" size="small">
                {briefing.opening}
              </Text>
            </Flex.Item>
          ) : null}
          <Flex.Item>
            <Flex gap="x-small" wrap="wrap" justifyItems="center">
              <Flex.Item>
                <Pill>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="h-3 w-3 text-emerald-500" aria-hidden />
                    {formatDuration(durationSec)}
                  </span>
                </Pill>
              </Flex.Item>
              <Flex.Item>
                <Pill>
                  <span className="inline-flex items-center gap-1.5">
                    <Headphones
                      className="h-3 w-3 text-slate-400"
                      aria-hidden
                    />
                    Turns: {turnsTaken}
                  </span>
                </Pill>
              </Flex.Item>
            </Flex>
          </Flex.Item>
        </Flex>
      </View>

      {/* Body — summary + objectives | transcript */}
      <div className="flex flex-1 min-h-0 flex-col gap-3 overflow-hidden lg:flex-row">
        <aside className="flex w-full shrink-0 flex-col overflow-hidden lg:w-80">
          <View
            as="div"
            display="block"
            background="primary"
            borderRadius="medium"
            borderWidth="small"
            borderColor="primary"
            height="100%"
            overflowY="auto"
            padding="small"
          >
            <Flex direction="column" gap="small" alignItems="stretch">
              <Flex.Item>
                <View
                  as="article"
                  display="block"
                  background="secondary"
                  borderRadius="medium"
                  borderWidth="small"
                  borderColor="primary"
                  padding="small"
                >
                  <Text
                    transform="uppercase"
                    weight="bold"
                    size="x-small"
                    color="secondary"
                  >
                    Summary
                  </Text>
                  <View as="div" margin="xx-small 0 0 0">
                    <Text size="small">{summary}</Text>
                  </View>
                  <View as="div" margin="x-small 0 0 0">
                    <Text size="x-small" color="secondary">
                      Completion reason: {completionReason}
                    </Text>
                  </View>
                </View>
              </Flex.Item>
              <Flex.Item>
                <View as="div" display="block">
                  <Text
                    transform="uppercase"
                    weight="bold"
                    size="x-small"
                    color="secondary"
                  >
                    Objectives
                  </Text>
                </View>
                <View as="div" margin="x-small 0 0 0">
                  <Flex direction="column" gap="x-small" alignItems="stretch">
                    {objectiveList.map((entry, index) => {
                      const objective = entry.data;
                      const status = entry.status;
                      const statusLabel =
                        status === "completed"
                          ? "Completed"
                          : status === "in_progress"
                            ? "In progress"
                            : "Pending";
                      const pillColor =
                        status === "completed"
                          ? "success"
                          : status === "in_progress"
                            ? "warning"
                            : "primary";
                      const iconClass =
                        status === "completed"
                          ? "text-emerald-500"
                          : status === "in_progress"
                            ? "text-amber-500"
                            : "text-slate-300";
                      const StatusIcon =
                        status === "completed" ? CheckCircle2 : Circle;
                      return (
                        <Flex.Item
                          key={entry.entryKey ?? `objective-${index}`}
                        >
                          <View
                            as="div"
                            display="block"
                            background="primary"
                            borderRadius="medium"
                            borderWidth="small"
                            borderColor={
                              status === "completed" ? "success" : "primary"
                            }
                            padding="x-small small"
                          >
                            <Flex alignItems="start" gap="x-small">
                              <Flex.Item shouldShrink={false}>
                                <StatusIcon
                                  className={`mt-0.5 h-4 w-4 ${iconClass}`}
                                  aria-hidden
                                />
                              </Flex.Item>
                              <Flex.Item shouldGrow shouldShrink>
                                <Text
                                  as="div"
                                  weight="bold"
                                  size="small"
                                  wrap="break-word"
                                >
                                  {objective.label}
                                </Text>
                                {objective.description ? (
                                  <View as="div" margin="xx-small 0 0 0">
                                    <Text size="x-small" color="secondary">
                                      {objective.description}
                                    </Text>
                                  </View>
                                ) : null}
                                <View as="div" margin="xx-small 0 0 0">
                                  <Pill
                                    color={
                                      pillColor as
                                        | "primary"
                                        | "success"
                                        | "warning"
                                    }
                                  >
                                    {statusLabel}
                                  </Pill>
                                </View>
                                {status !== "completed" ? (
                                  <View as="div" margin="xx-small 0 0 0">
                                    <Text size="x-small" color="secondary">
                                      Nudge: keep weaving this before wrapping
                                      the next scene.
                                    </Text>
                                  </View>
                                ) : null}
                              </Flex.Item>
                            </Flex>
                          </View>
                        </Flex.Item>
                      );
                    })}
                  </Flex>
                </View>
              </Flex.Item>
            </Flex>
          </View>
        </aside>

        <View
          as="div"
          display="block"
          background="primary"
          borderRadius="medium"
          borderWidth="small"
          borderColor="primary"
          height="100%"
          width="100%"
        >
          <div className="flex h-full min-h-0 flex-col">
            <View
              as="div"
              display="block"
              background="secondary"
              borderWidth="0 0 small 0"
              borderColor="primary"
              padding="x-small medium"
            >
              <Text
                transform="uppercase"
                weight="bold"
                size="x-small"
                color="secondary"
              >
                Conversation playback ({orderedTranscript.length} turns)
              </Text>
            </View>
            <div
              ref={transcriptViewportRef}
              className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3"
            >
              <div className="flex flex-col gap-3">
                {orderedTranscript.map((message, index) => {
                  const isUserMessage = message.speaker === "user";
                  const displayTurn = index + 1;
                  return (
                    <div
                      key={message.id}
                      className={`flex w-full items-end gap-2 ${
                        isUserMessage ? "justify-end text-right" : "text-left"
                      }`}
                    >
                      {!isUserMessage ? (
                        <Avatar name={persona.name} size="x-small" />
                      ) : null}
                      <div
                        className={`max-w-[85%] px-4 py-3 text-sm leading-relaxed text-left ${
                          isUserMessage
                            ? "bg-emerald-500 text-white shadow-md rounded-2xl rounded-br-sm"
                            : "border border-slate-200 bg-white text-slate-800 shadow-sm rounded-2xl rounded-bl-sm"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-3 text-[10px] font-bold uppercase tracking-[0.15em] opacity-60 mb-1">
                          <span>{isUserMessage ? "You" : persona.name}</span>
                          <span>Turn {displayTurn}</span>
                        </div>
                        <p className="wrap-break-word text-[15px] whitespace-pre-wrap">
                          {message.text}
                        </p>
                        {message.audioUrl ? (
                          <div className="mt-3">
                            <audio
                              controls
                              className={`w-full h-8 rounded-md border p-0.5 transition focus:outline-none focus:ring-2 focus:ring-emerald-400 ${
                                isUserMessage
                                  ? "bg-emerald-600/30 border-emerald-400/30"
                                  : "bg-slate-50 border-slate-200"
                              }`}
                              src={message.audioUrl}
                            />
                          </div>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <View
              as="footer"
              display="block"
              borderWidth="small 0 0 0"
              borderColor="primary"
              padding="x-small medium"
              textAlign="center"
            >
              <Text size="x-small" color="secondary">
                Full audio + transcript archived — playback is read-only.
              </Text>
            </View>
          </div>
        </View>
      </div>

      {/* Footer note */}
      <View
        as="footer"
        display="block"
        padding="x-small medium"
      >
        <Flex justifyItems="space-between" wrap="wrap" gap="x-small">
          <Flex.Item shouldGrow shouldShrink>
            <Text size="small" color="secondary">
              This conversation with {persona.name} is locked. Use the
              workflow controls below to continue.
            </Text>
          </Flex.Item>
          {hasNextScene ? (
            <Flex.Item>
              <Text size="x-small" color="secondary">
                Next steps are available from the global Next button.
              </Text>
            </Flex.Item>
          ) : null}
        </Flex>
      </View>
    </motion.section>
  );
}
