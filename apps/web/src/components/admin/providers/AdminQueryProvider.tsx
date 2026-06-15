"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";

import { persistAdminQueryCache, restoreAdminQueryCache } from "@/lib/admin/api/query-cache";
import { isAdminQueryKey } from "@/lib/admin/api/query-keys";

function buildQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: (failureCount, error) => {
          const message = error instanceof Error ? error.message : "";
          if (message.toLowerCase().includes("unauthorized")) {
            return false;
          }
          return failureCount < 2;
        },
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

export function AdminQueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => buildQueryClient());
  const restoreCompleteRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let persistTimer: ReturnType<typeof setTimeout> | null = null;

    const flushPersistedState = () => {
      if (!restoreCompleteRef.current) {
        return;
      }

      if (persistTimer !== null) {
        clearTimeout(persistTimer);
      }

      persistTimer = setTimeout(() => {
        void persistAdminQueryCache(queryClient);
      }, 250);
    };

    const restorePersistedState = async () => {
      const restored = await restoreAdminQueryCache(queryClient);
      if (cancelled) {
        return;
      }

      restoreCompleteRef.current = true;
      flushPersistedState();

      if (!restored) {
        return;
      }

      void queryClient.invalidateQueries({
        predicate: (query) => isAdminQueryKey(query.queryKey),
        refetchType: "active",
      });
    };

    const unsubscribe = queryClient.getQueryCache().subscribe(() => {
      flushPersistedState();
    });

    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden") {
        void persistAdminQueryCache(queryClient);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    void restorePersistedState();

    return () => {
      cancelled = true;
      unsubscribe();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (persistTimer !== null) {
        clearTimeout(persistTimer);
      }
    };
  }, [queryClient]);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
