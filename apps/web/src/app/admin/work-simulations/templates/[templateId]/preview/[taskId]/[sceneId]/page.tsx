import { SceneDetailView } from "@/components/simulation/detail/SceneDetailView";

export default async function AdminTemplatePreviewScenePage({
  params,
}: {
  params: Promise<{ taskId: string; sceneId: string }>;
}) {
  const { taskId, sceneId } = await params;
  return <SceneDetailView taskId={taskId} sceneId={sceneId} />;
}
