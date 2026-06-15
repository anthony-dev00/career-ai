import { TaskDetailView } from "@/components/simulation/detail/TaskDetailView";

export default async function AdminTemplatePreviewTaskPage({
  params,
}: {
  params: Promise<{ taskId: string }>;
}) {
  const { taskId } = await params;
  return <TaskDetailView taskId={taskId} />;
}
