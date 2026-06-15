import { notFound, redirect } from "next/navigation";

import { SceneDetailView } from "@/components/simulation/detail/SceneDetailView";
import { getServerSession } from "@/lib/auth/server";
import { loadSimulationState } from "@/lib/simulation/state";

export default async function SimulationScenePage({
  params,
}: {
  params: Promise<{ id: string; taskId: string; sceneId: string }>;
}) {
  const session = await getServerSession();

  if (!session?.user?.id) {
    redirect("/auth/signin");
  }

  const { id, taskId, sceneId } = await params;
  const state = await loadSimulationState(id, session.user.id);

  if (!state) {
    notFound();
  }

  const task = state.tasks.find((entry) => entry.id === taskId);
  const scene = task?.scenes.find((entry) => entry.id === sceneId);

  if (!scene) {
    notFound();
  }

  return (
    <SceneDetailView
      taskId={taskId}
      sceneId={sceneId}
      initialScene={scene}
    />
  );
}
