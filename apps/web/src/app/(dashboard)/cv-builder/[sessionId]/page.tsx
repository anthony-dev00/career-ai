import { ClientCVBuilderResume } from "./ClientCVBuilderResume";

interface CVBuilderResumePageProps {
  params: Promise<{ sessionId: string }>;
}

export default async function CVBuilderResumePage({ params }: CVBuilderResumePageProps) {
  const { sessionId } = await params;
  return <ClientCVBuilderResume sessionId={sessionId} />;
}
