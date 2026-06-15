"use client";

import React from "react";
import { Mic } from "lucide-react";

import { Alert, Button, Heading, Spinner, Text, View } from "@instructure/ui";
import type { MicPermissionStatus } from "../hooks/useMicrophonePermissions";

interface PermissionOverlayProps {
  personaName: string;
  micPermissionStatus: MicPermissionStatus;
  micPermissionLoading: boolean;
  permissionButtonLabel: string;
  requestMicrophoneAccess: () => void;
}

/**
 * Microphone-access overlay. Sits inside the Call surface (absolute
 * positioned to inset-0) so the kid sees a clear request before voice
 * connects. Uses InstUI primitives end-to-end — the inner card is a
 * `View` with InstUI border/shadow/padding tokens, the heading + helper
 * copy use `Heading`/`Text`, and the denied state surfaces as an
 * `Alert` (variant=error) for free screen-reader semantics.
 */
export function PermissionOverlay({
  personaName,
  micPermissionStatus,
  micPermissionLoading,
  permissionButtonLabel,
  requestMicrophoneAccess,
}: PermissionOverlayProps) {
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-white/95 px-4 backdrop-blur sm:rounded-3xl">
      <View
        as="div"
        background="primary"
        borderRadius="large"
        borderWidth="small"
        borderColor="primary"
        shadow="resting"
        padding="x-large"
        maxWidth="28rem"
        textAlign="center"
      >
        <View
          as="div"
          display="inline-block"
          background="secondary"
          borderRadius="circle"
          padding="medium"
          margin="0 0 small 0"
        >
          <Mic className="h-6 w-6 text-slate-500" aria-hidden />
        </View>
        <Heading level="h2" variant="titleCardLarge">
          Enable your microphone
        </Heading>
        <View as="div" margin="x-small 0 medium 0">
          <Text size="medium" color="secondary">
            We need access to your mic before connecting you with {personaName}.
          </Text>
        </View>
        {micPermissionStatus === "denied" ? (
          <View as="div" margin="0 0 medium 0">
            <Alert variant="error" margin="0">
              Microphone access was blocked. Allow access in your browser and
              try again.
            </Alert>
          </View>
        ) : null}
        <Button
          color="primary"
          interaction={micPermissionLoading ? "disabled" : "enabled"}
          onClick={() => {
            void requestMicrophoneAccess();
          }}
          renderIcon={
            micPermissionLoading ? (
              <Spinner renderTitle="Loading" size="x-small" />
            ) : (
              <Mic className="h-4 w-4" aria-hidden />
            )
          }
        >
          {permissionButtonLabel}
        </Button>
        <View as="div" margin="medium 0 0 0">
          <Text size="small" color="secondary">
            Tap the mic button whenever you&apos;re ready to activate your mic.
          </Text>
        </View>
      </View>
    </div>
  );
}
