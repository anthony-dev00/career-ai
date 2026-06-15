"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Button,
  Flex,
  Heading,
  IconChatLine,
  Pill,
  Spinner,
  Text,
  View,
} from "@instructure/ui";

type ChatStatus =
  | { kind: "probing" }
  | { kind: "ready" }
  | { kind: "unavailable"; reason: string };

// Polls `window.$chatwoot` for up to ~3s. The SDK script is injected
// by <ChatwootWidget /> in the dashboard shell — usually ready by the
// time the help page renders, but on cold loads we may beat it.
function useChatStatus(): ChatStatus {
  const [status, setStatus] = useState<ChatStatus>({ kind: "probing" });

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (window.$chatwoot) {
      setStatus({ kind: "ready" });
      return;
    }

    let cancelled = false;
    const start = Date.now();
    const id = window.setInterval(() => {
      if (cancelled) return;
      if (window.$chatwoot) {
        setStatus({ kind: "ready" });
        window.clearInterval(id);
        return;
      }
      if (Date.now() - start > 3000) {
        // Likely missing env vars (CHATWOOT_BASE_URL / WEBSITE_TOKEN /
        // HMAC). The identity endpoint returns 503 in that case;
        // confirm so we can show a precise reason.
        window.clearInterval(id);
        fetch("/api/chatwoot/identity", { credentials: "include" })
          .then(async (r) => {
            if (cancelled) return;
            if (r.status === 503) {
              const body = (await r.json().catch(() => ({}))) as {
                error?: string;
              };
              setStatus({
                kind: "unavailable",
                reason:
                  body.error ?? "Live chat isn't configured in this environment",
              });
            } else if (!r.ok) {
              setStatus({
                kind: "unavailable",
                reason: "Couldn't reach the chat service",
              });
            } else {
              // 200 but widget never mounted — script blocked by an
              // extension, CSP, or network. User-actionable hint.
              setStatus({
                kind: "unavailable",
                reason:
                  "Chat service responded but the widget didn't load. Disable ad blockers and refresh.",
              });
            }
          })
          .catch(() => {
            if (cancelled) return;
            setStatus({
              kind: "unavailable",
              reason: "Network error reaching chat service",
            });
          });
      }
    }, 200);

    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  return status;
}

export function LiveChatPanel() {
  const status = useChatStatus();
  const [opened, setOpened] = useState(false);

  // Auto-open as soon as the SDK reports ready. One-shot — re-opening
  // is the user's job via the button below.
  useEffect(() => {
    if (status.kind === "ready" && !opened) {
      window.$chatwoot?.toggle("open");
      setOpened(true);
    }
  }, [status, opened]);

  const openNow = useCallback(() => {
    if (window.$chatwoot) {
      window.$chatwoot.toggle("open");
    }
  }, []);

  return (
    <View
      as="div"
      background="primary"
      borderRadius="large"
      borderWidth="small"
      shadow="resting"
      padding="large"
    >
      <Flex direction="column" gap="medium">
        <Flex.Item>
          <Flex gap="small" alignItems="center">
            <Flex.Item>
              <View
                as="span"
                display="inline-block"
                padding="x-small"
                background="secondary"
                borderRadius="circle"
              >
                <Text color="brand">
                  <IconChatLine size="small" />
                </Text>
              </View>
            </Flex.Item>
            <Flex.Item shouldGrow shouldShrink>
              <Heading level="h3" margin="0">
                Live Chat
              </Heading>
              <Text color="secondary" size="small">
                Real-time conversation with our team. History persists across
                devices.
              </Text>
            </Flex.Item>
            <Flex.Item>
              {status.kind === "probing" && (
                <Pill color="info">Connecting</Pill>
              )}
              {status.kind === "ready" && <Pill color="success">Online</Pill>}
              {status.kind === "unavailable" && (
                <Pill color="danger">Unavailable</Pill>
              )}
            </Flex.Item>
          </Flex>
        </Flex.Item>

        {status.kind === "probing" && (
          <Flex.Item>
            <Flex gap="small" alignItems="center">
              <Flex.Item>
                <Spinner renderTitle="Loading chat" size="x-small" />
              </Flex.Item>
              <Flex.Item shouldGrow shouldShrink>
                <Text color="secondary">
                  Loading chat service…
                </Text>
              </Flex.Item>
            </Flex>
          </Flex.Item>
        )}

        {status.kind === "ready" && (
          <>
            <Flex.Item>
              <Alert variant="success" margin="0">
                Chat is open in the bottom-right corner. Type your message
                there — it stays linked to your account, so you can pick the
                conversation back up on any device.
              </Alert>
            </Flex.Item>
            <Flex.Item>
              <Flex gap="small" alignItems="center">
                <Flex.Item>
                  <Button color="primary" onClick={openNow}>
                    Reopen chat
                  </Button>
                </Flex.Item>
                <Flex.Item shouldGrow shouldShrink>
                  <Text size="small" color="secondary">
                    Closed it by accident? This button pops it back up.
                  </Text>
                </Flex.Item>
              </Flex>
            </Flex.Item>
          </>
        )}

        {status.kind === "unavailable" && (
          <Flex.Item>
            <Alert variant="error" margin="0">
              {status.reason}. Pick another category above or email{" "}
              <Text weight="bold">help@mythorneai.com</Text> in the meantime.
            </Alert>
          </Flex.Item>
        )}
      </Flex>
    </View>
  );
}
