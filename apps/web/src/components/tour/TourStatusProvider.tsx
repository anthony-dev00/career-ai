"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

export interface TourStatusEntry {
  completed: boolean;
  currentStep: number;
}

export interface TourStatusContextValue {
  page: TourStatusEntry;
  modules: Record<string, TourStatusEntry>;
  refetch: () => Promise<void>;
  setOptimistic: (patch: {
    page?: TourStatusEntry;
    modules?: Record<string, TourStatusEntry>;
  }) => void;
}

const TourStatusContext = createContext<TourStatusContextValue | null>(null);

const FALLBACK: TourStatusEntry = { completed: true, currentStep: 0 };

interface TourStatusProviderProps {
  children: ReactNode;
  moduleIds?: string[];
  /** Seed value from SSR to avoid an extra client round-trip. */
  initialPage?: TourStatusEntry;
  /**
   * SSR-seeded module statuses keyed by moduleId. When provided, the
   * client skips the boot-time fetch for those modules — the boot fetch
   * was 5 parallel `/api/tour/status` requests on every dashboard mount,
   * which showed up as a perceptible stall on overview pages.
   */
  initialModules?: Record<string, TourStatusEntry>;
}

export function TourStatusProvider({
  children,
  moduleIds = [],
  initialPage,
  initialModules,
}: TourStatusProviderProps) {
  const [page, setPage] = useState<TourStatusEntry>(initialPage ?? FALLBACK);
  const [modules, setModules] = useState<Record<string, TourStatusEntry>>(
    initialModules ?? {},
  );
  // Track whether the page status was supplied by SSR. If yes, skip the
  // boot fetch entirely (the layout already read it from prisma).
  const hasSeededPage = initialPage !== undefined;
  const hasSeededModules =
    initialModules !== undefined &&
    Object.keys(initialModules).length > 0;

  const moduleIdsKey = useMemo(() => moduleIds.join("␟"), [moduleIds]);
  const moduleIdsForFetch = useMemo(
    () => (moduleIdsKey ? moduleIdsKey.split("␟") : []),
    [moduleIdsKey],
  );

  const fetchAll = useCallback(async () => {
    const requests: Array<Promise<void>> = [];

    requests.push(
      fetch("/api/tour/status")
        .then((res) => (res.ok ? (res.json() as Promise<TourStatusEntry>) : FALLBACK))
        .then(setPage)
        .catch(() => setPage(FALLBACK)),
    );

    for (const id of moduleIdsForFetch) {
      requests.push(
        fetch(`/api/tour/status?moduleId=${encodeURIComponent(id)}`)
          .then((res) => (res.ok ? (res.json() as Promise<TourStatusEntry>) : FALLBACK))
          .then((entry) => setModules((prev) => ({ ...prev, [id]: entry })))
          .catch(() =>
            setModules((prev) => ({ ...prev, [id]: FALLBACK })),
          ),
      );
    }

    await Promise.all(requests);
  }, [moduleIdsForFetch]);

  useEffect(() => {
    // Skip the 5-fetch boot storm when SSR already seeded everything.
    if (hasSeededPage && hasSeededModules) return;
    void fetchAll();
  }, [fetchAll, hasSeededPage, hasSeededModules]);

  const setOptimistic = useCallback(
    (patch: {
      page?: TourStatusEntry;
      modules?: Record<string, TourStatusEntry>;
    }) => {
      if (patch.page) setPage(patch.page);
      if (patch.modules) setModules((prev) => ({ ...prev, ...patch.modules }));
    },
    [],
  );

  const value = useMemo<TourStatusContextValue>(
    () => ({ page, modules, refetch: fetchAll, setOptimistic }),
    [page, modules, fetchAll, setOptimistic],
  );

  return (
    <TourStatusContext.Provider value={value}>
      {children}
    </TourStatusContext.Provider>
  );
}

/** Throws if used outside a <TourStatusProvider />. */
export function useTourStatus(): TourStatusContextValue {
  const ctx = useContext(TourStatusContext);
  if (!ctx) {
    throw new Error("useTourStatus must be used within <TourStatusProvider />");
  }
  return ctx;
}

/** Non-throwing variant for components that may render outside the provider. */
export function useOptionalTourStatus(): TourStatusContextValue | null {
  return useContext(TourStatusContext);
}
