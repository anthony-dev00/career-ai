"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { PartialCVAnalysisResponse } from "@/types/cv";

interface UseSSEConnectionProps {
  url: string;
  enabled?: boolean;
  maxRetries?: number;
  retryDelay?: number;
}

interface SSEState {
  data: PartialCVAnalysisResponse | null;
  connected: boolean;
  error: string | null;
  retryCount: number;
  isComplete: boolean;
}

export const useSSEConnection = ({
  url,
  enabled = true,
  maxRetries = 5,
  retryDelay = 3000,
}: UseSSEConnectionProps) => {
  const [state, setState] = useState<SSEState>({
    data: null,
    connected: false,
    error: null,
    retryCount: 0,
    isComplete: false,
  });

  const eventSourceRef = useRef<EventSource | null>(null);
  const retryTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const mountedRef = useRef(true);

  const cleanup = useCallback(() => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    if (retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }
  }, []);

  const connect = useCallback(() => {
    if (!enabled || !mountedRef.current) return;

    cleanup();

    const eventSource = new EventSource(url);
    eventSourceRef.current = eventSource;

    eventSource.onopen = () => {
      if (!mountedRef.current) return;
      setState((prev) => ({
        ...prev,
        connected: true,
        error: null,
        retryCount: 0,
      }));
    };

    eventSource.addEventListener("connected", (_event) => {
      if (!mountedRef.current) return;
    });

    eventSource.addEventListener("progress", (event) => {
      if (!mountedRef.current) return;
      try {
        const data = JSON.parse(event.data) as PartialCVAnalysisResponse;
        setState((prev) => ({
          ...prev,
          data,
          error: null,
        }));
      } catch {
      }
    });

    eventSource.addEventListener("complete", (event) => {
      if (!mountedRef.current) return;
      try {
        const data = JSON.parse(event.data) as PartialCVAnalysisResponse;
        setState((prev) => ({
          ...prev,
          data,
          isComplete: true,
          error: null,
        }));
        cleanup();
      } catch {
      }
    });

    eventSource.addEventListener("error", (event) => {
      if (!mountedRef.current) return;
      try {
        const errorData = JSON.parse((event as MessageEvent).data);
        setState((prev) => ({
          ...prev,
          error: errorData.message || "Analysis error occurred",
        }));
      } catch {
      }
    });

    eventSource.addEventListener("ping", () => {
      // Handle keep-alive pings (no action needed)
    });

    eventSource.onerror = () => {
      if (!mountedRef.current) return;

      setState((prev) => {
        const newRetryCount = prev.retryCount + 1;

        if (newRetryCount >= maxRetries) {
          cleanup();
          return {
            ...prev,
            connected: false,
            error: `Connection failed after ${maxRetries} attempts`,
            retryCount: newRetryCount,
          };
        }

        // Schedule retry
        retryTimeoutRef.current = setTimeout(() => {
          if (mountedRef.current) {
            connect();
          }
        }, retryDelay * Math.pow(2, newRetryCount - 1)); // Exponential backoff

        return {
          ...prev,
          connected: false,
          error: `Connection lost, retrying... (${newRetryCount}/${maxRetries})`,
          retryCount: newRetryCount,
        };
      });
    };
  }, [url, enabled, maxRetries, retryDelay, cleanup]);

  const disconnect = useCallback(() => {
    cleanup();
    setState((prev) => ({
      ...prev,
      connected: false,
    }));
  }, [cleanup]);

  const reconnect = useCallback(() => {
    setState((prev) => ({
      ...prev,
      retryCount: 0,
      error: null,
    }));
    connect();
  }, [connect]);

  // Effect to handle connection
  useEffect(() => {
    if (enabled && !state.isComplete) {
      connect();
    }

    // Cleanup on unmount
    return () => {
      mountedRef.current = false;
      cleanup();
    };
  }, [enabled, connect, cleanup, state.isComplete]);

  // Handle visibility change (reconnect when tab becomes visible)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (
        document.visibilityState === "visible" &&
        enabled &&
        !state.connected &&
        !state.isComplete
      ) {
        reconnect();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [enabled, state.connected, state.isComplete, reconnect]);

  return {
    ...state,
    reconnect,
    disconnect,
  };
};
