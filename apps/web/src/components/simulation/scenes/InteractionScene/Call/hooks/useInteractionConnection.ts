import {
  useEffect,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from "react";

import { publicEnv } from "@/lib/env/public";
import type {
  InteractionWsClientMessage,
  InteractionWsServerMessage,
} from "@/types/simulations/interaction-scene/ws";
import { setRuntimeVoiceServiceBase } from "../utils";

interface UseInteractionConnectionParams {
  sceneId: string;
  handleServerMessageRef: MutableRefObject<
    (payload: InteractionWsServerMessage) => void
  >;
  setWsState: Dispatch<
    SetStateAction<"connecting" | "ready" | "closed" | "error">
  >;
  setErrorMessage: Dispatch<SetStateAction<string | null>>;
  socketRef: MutableRefObject<WebSocket | null>;
  safeSendRef: MutableRefObject<(message: InteractionWsClientMessage) => void>;
  onConnectionLost: () => void;
  suppressDisconnectRef: MutableRefObject<boolean>;
}

export function useInteractionConnection({
  sceneId,
  handleServerMessageRef,
  setWsState,
  setErrorMessage,
  socketRef,
  safeSendRef,
  onConnectionLost,
  suppressDisconnectRef,
}: UseInteractionConnectionParams) {
  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    let cancelled = false;
    let socket: WebSocket | null = null;
    let hadOpenConnection = false;

    const connect = async () => {
      const serviceUrl = publicEnv("NEXT_PUBLIC_SERVICE_URL")?.trim();
      const backendUrl = publicEnv("NEXT_PUBLIC_BACKEND_URL")?.trim();
      const configuredBase =
        (serviceUrl && serviceUrl.length ? serviceUrl : null) ??
        (backendUrl && backendUrl.length ? backendUrl : null);

      if (!configuredBase && process.env.NODE_ENV !== "production") {
        setErrorMessage(
          "Voice service URL is not configured. Set NEXT_PUBLIC_SERVICE_URL (or NEXT_PUBLIC_BACKEND_URL) to your /service host.",
        );
      }

      const base = configuredBase ?? window.location.origin;
      setRuntimeVoiceServiceBase(base);
      const url = new URL(
        `/voice/v1/work-simulations/interaction-scenes/scenes/${sceneId}/ws`,
        base,
      );
      url.protocol = url.protocol === "https:" ? "wss:" : "ws:";

      try {
        const { getSession } = await import("@/lib/auth/client");
        const session = await getSession();
        if (session?.jwt) {
          url.searchParams.set("token", session.jwt);
        }
      } catch {
      }

      if (cancelled) {
        return;
      }

      socket = new WebSocket(url.toString());
      socketRef.current = socket;
      setWsState("connecting");

      safeSendRef.current = (message) => {
        if (!socket || socket.readyState !== WebSocket.OPEN) {
          if (!suppressDisconnectRef.current) {
            onConnectionLost();
          }
          setWsState("error");
          return;
        }
        try {
          socket.send(JSON.stringify(message));
        } catch {
          if (!suppressDisconnectRef.current) {
            onConnectionLost();
          }
          setWsState("error");
        }
      };

      const handleMessage = (event: MessageEvent) => {
        try {
          const payload = JSON.parse(event.data) as InteractionWsServerMessage;
          handleServerMessageRef.current(payload);
        } catch {
        }
      };

      const handleError = () => {
        if (!suppressDisconnectRef.current && hadOpenConnection) {
          onConnectionLost();
        }
        setWsState("error");
      };

      const handleOpen = () => {
        hadOpenConnection = true;
      };

      const handleClose = () => {
        if (socketRef.current === socket) {
          socketRef.current = null;
        }
        if (!suppressDisconnectRef.current && hadOpenConnection) {
          onConnectionLost();
        }
        setWsState("closed");
      };

      socket.addEventListener("open", handleOpen);
      socket.addEventListener("message", handleMessage);
      socket.addEventListener("error", handleError);
      socket.addEventListener("close", handleClose);

      const currentSocket = socket;

      cleanupFns = () => {
        currentSocket.removeEventListener("open", handleOpen);
        currentSocket.removeEventListener("message", handleMessage);
        currentSocket.removeEventListener("error", handleError);
        currentSocket.removeEventListener("close", handleClose);
      };
    };

    let cleanupFns: (() => void) | null = null;

    void connect().catch(() => {
      if (cancelled) return;
      setErrorMessage("connection-lost");
      setWsState("error");
    });

    return () => {
      cancelled = true;
      cleanupFns?.();
      if (
        socket &&
        (socket.readyState === WebSocket.OPEN ||
          socket.readyState === WebSocket.CONNECTING)
      ) {
        socket.close();
      }
      if (socket && socketRef.current === socket) {
        socketRef.current = null;
      }
      safeSendRef.current = () => undefined;
    };
  }, [
    sceneId,
    handleServerMessageRef,
    setWsState,
    setErrorMessage,
    socketRef,
    safeSendRef,
    onConnectionLost,
    suppressDisconnectRef,
  ]);
}
