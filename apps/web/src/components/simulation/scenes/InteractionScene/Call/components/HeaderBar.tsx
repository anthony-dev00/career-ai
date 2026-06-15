import React from "react";
import { AlertTriangle, PhoneOff, Volume2, VolumeX } from "lucide-react";

import {
  Alert,
  Avatar,
  Button,
  Flex,
  Pill,
  Text,
  Tooltip,
  View,
} from "@instructure/ui";

interface ConnectionStatus {
  label: string;
  /** Legacy tailwind tone classes (kept for any caller that still reads
   * them); the new HeaderBar only uses `label` and `dot` for the InstUI
   * Pill rendering. */
  tone?: string;
  /** Tailwind colour class for the status dot, e.g. "bg-emerald-500". */
  dot: string;
}

interface HeaderBarProps {
  title: string;
  personaName: string;
  connectionStatus: ConnectionStatus;
  presenceLabel: string;
  callDuration: number;
  isMuted: boolean;
  onToggleMute: () => void;
  onCancel: () => void;
  endingSession: boolean;
  errorMessage: string | null;
}

/**
 * Call HeaderBar — single row: persona avatar + role/title eyebrow,
 * connection pill with running call timer, mute toggle, end-call button.
 * Built on InstUI primitives (Avatar, Pill, Button, Tooltip, Flex)
 * with one mute IconButton fallback for tight viewports.
 */
export function HeaderBar({
  title,
  personaName,
  connectionStatus,
  presenceLabel: _presenceLabel,
  callDuration,
  isMuted,
  onToggleMute,
  onCancel,
  endingSession,
  errorMessage,
}: HeaderBarProps) {
  const durationLabel = new Date(callDuration * 1000)
    .toISOString()
    .substring(14, 19);

  return (
    <View
      as="header"
      display="block"
      borderWidth="0 0 small 0"
      borderColor="primary"
      padding="0 0 x-small 0"
    >
      <Flex alignItems="center" gap="small" wrap="wrap">
        <Flex.Item shouldGrow shouldShrink>
          <Flex alignItems="center" gap="small">
            <Flex.Item shouldShrink={false}>
              <Avatar name={personaName} size="x-small" />
            </Flex.Item>
            <Flex.Item shouldGrow shouldShrink>
              <Text
                as="div"
                weight="bold"
                transform="uppercase"
                color="secondary"
                size="x-small"
                wrap="break-word"
              >
                {personaName}
              </Text>
              <Text as="div" weight="bold" size="small" wrap="break-word">
                {title}
              </Text>
            </Flex.Item>
          </Flex>
        </Flex.Item>

        <Flex.Item shouldShrink={false}>
          <Flex alignItems="center" gap="x-small" wrap="wrap">
            <Flex.Item>
              <Pill>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden
                    className={`h-1.5 w-1.5 rounded-full ${connectionStatus.dot}`}
                  />
                  <span className="tabular-nums">{durationLabel}</span>
                </span>
              </Pill>
            </Flex.Item>
            <Flex.Item>
              <Tooltip
                renderTip={isMuted ? "Unmute speaker" : "Mute speaker"}
                placement="bottom"
              >
                <Button
                  size="small"
                  color="secondary"
                  onClick={onToggleMute}
                  renderIcon={
                    isMuted ? (
                      <VolumeX className="h-3.5 w-3.5" aria-hidden />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" aria-hidden />
                    )
                  }
                >
                  {isMuted ? "Unmute" : "Mute"}
                </Button>
              </Tooltip>
            </Flex.Item>
            <Flex.Item>
              <Button
                size="small"
                color="danger"
                interaction={endingSession ? "disabled" : "enabled"}
                onClick={onCancel}
                renderIcon={
                  <PhoneOff className="h-3.5 w-3.5" aria-hidden />
                }
              >
                {endingSession ? "Ending…" : "End Call"}
              </Button>
            </Flex.Item>
          </Flex>
        </Flex.Item>
      </Flex>

      {errorMessage ? (
        <View as="div" margin="x-small 0 0 0">
          <Alert variant="warning" margin="0">
            <Flex alignItems="center" gap="x-small">
              <Flex.Item shouldShrink={false}>
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden />
              </Flex.Item>
              <Flex.Item shouldGrow shouldShrink>
                <Text size="small">{errorMessage}</Text>
              </Flex.Item>
            </Flex>
          </Alert>
        </View>
      ) : null}
    </View>
  );
}
