"use client";

import { HydrationBoundary, type DehydratedState } from "@tanstack/react-query";

export function AdminHydrationBoundary({
  children,
  state,
}: {
  children: React.ReactNode;
  state?: DehydratedState;
}) {
  return <HydrationBoundary state={state}>{children}</HydrationBoundary>;
}
