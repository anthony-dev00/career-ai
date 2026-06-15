import React from "react";
import { Phone, Target } from "lucide-react";
import {
  Alert,
  Avatar,
  Button,
  Flex,
  Heading,
  Text,
  View,
} from "@instructure/ui";

import type {
  InteractionSceneObjective,
  InteractionSceneVoice,
} from "@/types/interactions";

interface PersonaPreview {
  name: string;
  role?: string;
  style?: string;
  voice?: InteractionSceneVoice;
}

interface CallPreviewProps {
  persona: PersonaPreview;
  briefing: {
    opening: string;
    summary?: string;
    setting?: string;
  };
  objectives: InteractionSceneObjective[];
  onStartCall: () => void;
  isStarting: boolean;
  startDisabled?: boolean;
  startDisabledReason?: string;
  startError: string | null;
}

/**
 * Pre-call briefing — sits before the LiveKit room opens. Pure InstUI:
 * `View` for the card chrome, `Avatar`/`Heading`/`Text` for the persona
 * header, `Flex` for the objectives stack, `Button`/`Alert` for the
 * start affordance and error surface. No Tailwind tones bleed through.
 */
export function CallPreview({
  persona,
  briefing: _briefing,
  objectives,
  onStartCall,
  isStarting,
  startDisabled,
  startDisabledReason,
  startError,
}: CallPreviewProps) {
  return (
    <View
      as="section"
      display="block"
      background="primary"
      borderWidth="small"
      borderColor="primary"
      borderRadius="large"
      padding="x-large"
      maxWidth="40rem"
      margin="0 auto"
      shadow="resting"
    >
      {/* Persona header */}
      <Flex direction="column" alignItems="center" gap="x-small">
        <Flex.Item>
          <Avatar
            name={persona.name}
            src="/images/avatars/simulation-generic-avatar.svg"
            size="x-large"
            alt={`${persona.name} avatar`}
          />
        </Flex.Item>
        <Flex.Item>
          <Heading variant="titleCardLarge" level="h2">
            {persona.name}
          </Heading>
        </Flex.Item>
        {persona.role ? (
          <Flex.Item>
            <Text color="secondary" size="small">
              {persona.role}
            </Text>
          </Flex.Item>
        ) : null}
      </Flex>

      {/* Objectives */}
      {objectives.length > 0 ? (
        <View as="div" margin="x-large 0 0 0">
          <Flex alignItems="center" gap="x-small" margin="0 0 small 0">
            <Flex.Item shouldShrink={false}>
              <Target className="size-4 text-slate-500" aria-hidden />
            </Flex.Item>
            <Flex.Item shouldGrow shouldShrink>
              <Text
                transform="uppercase"
                weight="bold"
                size="x-small"
                color="secondary"
              >
                Goals for this call
              </Text>
            </Flex.Item>
          </Flex>
          <Flex direction="column" gap="small" alignItems="stretch">
            {objectives.map((objective, index) => (
              <Flex.Item key={objective.id ?? `objective-${index}`}>
                <View
                  as="div"
                  display="block"
                  background="primary"
                  borderRadius="medium"
                  borderWidth="small"
                  borderColor="primary"
                  padding="small"
                >
                  <Flex alignItems="start" gap="small">
                    <Flex.Item shouldShrink={false}>
                      <View
                        as="span"
                        display="inline-block"
                        background="secondary"
                        borderRadius="circle"
                        padding="x-small"
                        width="2rem"
                        height="2rem"
                        textAlign="center"
                      >
                        <Text weight="bold" size="small">
                          {index + 1}
                        </Text>
                      </View>
                    </Flex.Item>
                    <Flex.Item shouldGrow shouldShrink>
                      <Text
                        as="div"
                        weight="bold"
                        size="medium"
                        wrap="break-word"
                      >
                        {objective.label}
                      </Text>
                      {objective.description ? (
                        <View as="div" margin="xx-small 0 0 0">
                          <Text size="small" color="secondary">
                            {objective.description}
                          </Text>
                        </View>
                      ) : null}
                    </Flex.Item>
                  </Flex>
                </View>
              </Flex.Item>
            ))}
          </Flex>
        </View>
      ) : null}

      {/* Action area */}
      <View as="div" margin="x-large 0 0 0">
        <Flex direction="column" alignItems="center" gap="x-small">
          <Flex.Item>
            <Button
              color="primary"
              size="large"
              display="block"
              interaction={
                isStarting || startDisabled ? "disabled" : "enabled"
              }
              onClick={onStartCall}
              renderIcon={<Phone className="size-5" aria-hidden />}
            >
              {isStarting ? "Connecting…" : "Start Conversation"}
            </Button>
          </Flex.Item>
          {startDisabledReason ? (
            <Flex.Item>
              <Text size="small" color="secondary">
                {startDisabledReason}
              </Text>
            </Flex.Item>
          ) : null}
          {startError ? (
            <Flex.Item>
              <Alert variant="error" margin="small 0 0 0">
                {startError}
              </Alert>
            </Flex.Item>
          ) : null}
        </Flex>
      </View>
    </View>
  );
}
