import { notFound, redirect } from "next/navigation";
import type { ReactNode } from "react";

import { getServerSession } from "@/lib/auth/server";
import { loadSimulationState } from "@/lib/simulation/state";
import { SimulationLayoutShell } from "./simulation-layout-shell";

export default async function SimulationLayout({
  children,
  params,
}: {
  children: ReactNode;
  params: Promise<{ id: string }>;
}) {
  const session = await getServerSession();

  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  const { id } = await params;

  const initialState = await loadSimulationState(id, session.user.id);

  if (!initialState) {
    notFound();
  }

  return (
    <SimulationLayoutShell
      key={`${session.user.id}-${initialState.session.id}`}
      initialState={initialState}
      ownerId={session.user.id}
    >
      {children}
    </SimulationLayoutShell>
  );
}
