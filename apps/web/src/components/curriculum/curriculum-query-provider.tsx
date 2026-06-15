"use client";

import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

function buildQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: false,
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

export function CurriculumQueryProvider({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => buildQueryClient());
  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
