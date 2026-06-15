import { TaskDetailView } from "@/components/simulation/detail/TaskDetailView";

export default async function SimulationTaskPage({
  params,
}: {
  params: Promise<{ taskId: string }>;
}) {
  const { taskId } = await params;

  return <TaskDetailView taskId={taskId} />;
}
