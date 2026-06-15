"use client";

import {
  createContext,
  useContext,
  type ReactNode,
} from "react";

interface TourReplayContextValue {
  isDashboardTourActive: boolean;
  startDashboardTour: () => Promise<void>;
}

const DEFAULT_TOUR_REPLAY_CONTEXT: TourReplayContextValue = {
  isDashboardTourActive: false,
  startDashboardTour: async () => {},
};

const TourReplayContext = createContext<TourReplayContextValue>(
  DEFAULT_TOUR_REPLAY_CONTEXT,
);

interface TourReplayProviderProps {
  children: ReactNode;
  value: TourReplayContextValue;
}

export function TourReplayProvider({
  children,
  value,
}: TourReplayProviderProps) {
  return (
    <TourReplayContext.Provider value={value}>
      {children}
    </TourReplayContext.Provider>
  );
}

export function useTourReplay() {
  return useContext(TourReplayContext);
}
