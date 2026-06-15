"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";

import { Alert, Heading, Text, View } from "@instructure/ui";
import { Call } from "@/components/simulation/scenes/InteractionScene/Call";
import { CallEnd } from "@/components/simulation/scenes/InteractionScene/CallEnd";
import { CallPreview } from "@/components/simulation/scenes/InteractionScene/Preview";
import { INTERACTION_TURN_LIMIT } from "@/lib/simulation/generation/constants";
import { unlockInteractionAudio } from "@/lib/speech/audio-unlock";
import { cn } from "@/lib/utils";
import type {
  InteractionSceneObjective,
  InteractionSceneVoice,
} from "@/types/interactions";
import type { InteractionCallCompletion } from "@/components/simulation/scenes/InteractionScene/Call/types";

type InteractionStage = "preview" | "call" | "summary";

interface InteractionScenePersona {
  name: string;
  role?: string;
  style?: string;
  voice?: InteractionSceneVoice;
}

interface InteractionSceneBriefing {
  opening: string;
  summary?: string;
  setting?: string;
}

export interface InteractionSceneProps {
  sceneId: string;
  persona: InteractionScenePersona;
  title: string;
  briefing: InteractionSceneBriefing;
  objectives: InteractionSceneObjective[];
  limits?: {
    maxTurns: number;
    maxDurationSec: number;
  };
  readingLevel?: string;
  difficulty?: string;
  nextScenePath?: string;
  onSceneComplete?: () => Promise<void> | void;
  scored?: boolean;
  readOnly?: boolean;
  "data-id"?: string;
}

type CompletionState = InteractionCallCompletion;

export function InteractionScene({
  sceneId,
  persona,
  title,
  briefing,
  objectives,
  limits,
  nextScenePath,
  onSceneComplete,
  scored = false,
  readOnly = false,
  "data-id": dataId,
}: InteractionSceneProps) {
  const router = useRouter();
  const [stage, setStage] = useState<InteractionStage>("preview");
  const [isStarting, setIsStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [completion, setCompletion] = useState<CompletionState | null>(null);
  const [readonlyLoading, setReadonlyLoading] = useState(false);
  const [checkingSavedSession, setCheckingSavedSession] = useState(false);
  const summaryFetchIdRef = useRef(0);

  const hasNextScene = Boolean(nextScenePath);
  const handleProceedToNextScene = useCallback(() => {
    if (!nextScenePath) {
      return;
    }
    router.push(nextScenePath);
  }, [nextScenePath, router]);

  const onStart = useCallback(async () => {
    if (isStarting) {
      return;
    }
    setIsStarting(true);
    setStartError(null);
    try {
      await unlockInteractionAudio();
      setStage("call");
    } catch (error) {
      setStartError(
        error instanceof Error
          ? error.message
          : "We could not start the call. Try again.",
      );
    } finally {
      setIsStarting(false);
    }
  }, [isStarting]);

  const onComplete = useCallback(
    async (summary: CompletionState) => {
      setCompletion(summary);
      setStage("summary");
      if (onSceneComplete) {
        try {
          await onSceneComplete();
        } catch {
        }
      }
    },
    [onSceneComplete],
  );

  const handleCallCancel = useCallback(() => {
    setCompletion(null);
    setStage("preview");
  }, []);

  const normalizedLimits = useMemo(() => {
    if (!limits) {
      return undefined;
    }
    const safeMaxTurns =
      typeof limits.maxTurns === "number" && Number.isFinite(limits.maxTurns)
        ? Math.min(limits.maxTurns, INTERACTION_TURN_LIMIT)
        : INTERACTION_TURN_LIMIT;
    return {
      ...limits,
      maxTurns: safeMaxTurns,
    };
  }, [limits]);

  const sceneLocked = (scored && !completion) || readOnly;

  useEffect(() => {
    if (readOnly) {
      setCheckingSavedSession(false);
      setReadonlyLoading(false);
      return;
    }

    if (completion) {
      setCheckingSavedSession(false);
      return;
    }

    let cancelled = false;
    const controller = new AbortController();
    const fetchId = ++summaryFetchIdRef.current;
    const shouldShowReadOnly = sceneLocked;

    setCheckingSavedSession(true);
    if (shouldShowReadOnly) {
      setReadonlyLoading(true);
    }

    async function fetchSummary() {
      try {
        const response = await fetch(
          `/api/simulations/scenes/interaction-scene/summary/${sceneId}`,
          { signal: controller.signal },
        );
        if (!response.ok) {
          if (response.status === 404) {
            return;
          }
          const errorText = await response.text();
          throw new Error(
            errorText || "Unable to load conversation history.",
          );
        }
        const payload = (await response.json()) as CompletionState;
        if (!cancelled && summaryFetchIdRef.current === fetchId) {
          setCompletion(payload);
          setStage("summary");
        }
      } catch (error) {
        if (cancelled) {
          return;
        }
        if (
          error instanceof DOMException &&
          error.name === "AbortError"
        ) {
          return;
        }
        if (summaryFetchIdRef.current === fetchId) {
          setStartError(
            error instanceof Error
              ? error.message
              : "Unable to load conversation history.",
          );
        }
      } finally {
        if (cancelled) {
          return;
        }
        if (summaryFetchIdRef.current === fetchId) {
          setCheckingSavedSession(false);
          if (shouldShowReadOnly) {
            setReadonlyLoading(false);
          }
        }
      }
    }

    void fetchSummary();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [completion, sceneId, sceneLocked, readOnly]);

  return (
    <div
      data-id={dataId}
      className="flex h-full min-h-0 flex-col bg-linear-to-br from-slate-50 via-white to-slate-100"
    >
      {/* Persona-name header only matters in the preview/locked stages —
          during the active call the HeaderBar inside <Call> shows persona
          + title + controls in one tight row, so the outer h1 is just
          duplicate chrome. */}
      {stage !== "call" || sceneLocked ? (
        <View
          as="header"
          display="block"
          background="primary"
          borderWidth="0 0 small 0"
          borderColor="primary"
          padding="medium"
        >
          <Heading level="h1" variant="titlePageDesktop">
            {persona.name}
          </Heading>
        </View>
      ) : null}

      <main
        className={cn(
          "flex w-full flex-1 min-h-0 flex-col",
          stage === "call"
            ? "gap-0 overflow-hidden px-0 py-0"
            : "gap-6 overflow-y-auto px-0 py-0 sm:px-6 sm:py-6",
        )}
      >
        {stage === "preview" ? (
          <CallPreview
            persona={persona}
            briefing={briefing}
            objectives={objectives}
            onStartCall={onStart}
            isStarting={isStarting}
            startDisabled={readOnly || checkingSavedSession}
            startDisabledReason={
              readOnly
                ? "Read-only preview mode."
                : checkingSavedSession
                ? "Checking for a saved conversation…"
                : undefined
            }
            startError={startError}
          />
        ) : null}

        {sceneLocked ? (
          <View
            as="div"
            display="block"
            background="primary"
            borderRadius="large"
            borderWidth="small"
            borderColor="primary"
            padding="large"
            shadow="resting"
            maxWidth="40rem"
            margin="0 auto"
          >
            <Heading level="h2" variant="titleCardLarge">
              This interaction is read-only
            </Heading>
            <View as="div" margin="x-small 0 0 0">
              <Text size="small" color="secondary">
                You’ve already wrapped this conversation with {persona.name}.
                Review the transcript and specifics from the simulation
                dashboard.
              </Text>
            </View>
            {readonlyLoading ? (
              <View as="div" margin="x-small 0 0 0">
                <Text size="x-small" color="secondary">
                  Loading your saved conversation…
                </Text>
              </View>
            ) : null}
            {startError && !readonlyLoading ? (
              <View as="div" margin="x-small 0 0 0">
                <Alert variant="error" margin="0">
                  {startError}
                </Alert>
              </View>
            ) : null}
          </View>
        ) : null}

        {stage === "call" && !sceneLocked ? (
          <Call
            sceneId={sceneId}
            persona={persona}
            title={title}
            objectives={objectives}
            limits={normalizedLimits}
            onComplete={onComplete}
            onCancel={handleCallCancel}
          />
        ) : null}

        {stage === "summary" && completion ? (
          <CallEnd
            persona={persona}
            briefing={briefing}
            objectives={objectives}
            objectiveProgress={completion.objectives}
            summary={completion.summary}
            completionReason={completion.completionReason}
            turnsTaken={completion.turnsTaken}
            durationSec={completion.durationSec}
            transcript={completion.transcript}
            hasNextScene={hasNextScene}
            onNext={hasNextScene ? handleProceedToNextScene : undefined}
          />
        ) : null}

        {startError && stage === "preview" ? (
          <View as="div" margin="medium auto 0 auto" maxWidth="40rem">
            <Alert variant="error" margin="0">
              {startError}
            </Alert>
          </View>
        ) : null}
      </main>

    </div>
  );
}
