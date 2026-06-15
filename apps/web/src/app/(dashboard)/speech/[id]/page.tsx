import { redirect } from "next/navigation";
import { getMembershipForUser } from "@/lib/server/organizations";
import { getAuthenticatedUser, prisma } from "@/lib/server/speech-data";
import SpeechSessionWorkspace from "@/components/speech/session/SpeechSessionWorkspace";
import { safeReturnTo } from "@/lib/utils";
import { fetchSlidesForSession } from "@/lib/speech/fetch-slides";

const MAX_TRANSCRIPT_VERSIONS = 3;

interface SpeechSessionPageProps {
  params: Promise<{
    id: string;
  }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function SpeechSessionPage({ params, searchParams }: SpeechSessionPageProps) {
  const { id: sessionId } = await params;
  const sParams = await searchParams;
  const fromLesson =
    typeof sParams.fromLesson === "string"
      ? sParams.fromLesson === "true" || sParams.fromLesson === "1"
      : false;
  const curriculumClassId =
    typeof sParams.curriculumClassId === "string" ? sParams.curriculumClassId : null;
  const curriculumLessonId =
    typeof sParams.curriculumLessonId === "string" ? sParams.curriculumLessonId : null;
  const returnTo = safeReturnTo(
    typeof sParams.returnTo === "string" ? sParams.returnTo : null,
  );

  let user: Awaited<ReturnType<typeof getAuthenticatedUser>>;
  try {
    user = await getAuthenticatedUser();
  } catch {
    redirect("/auth/signin");
  }

  const membership = await getMembershipForUser(user.id);
  const session = await prisma.speechCoachSession.findFirst({
    where: {
      id: sessionId,
      userId: user.id,
      organizationId: membership.organizationId,
    },
    select: {
      id: true,
      started: true,
      script: true,
      cluster: true,
      jobRole: true,
      presentationMode: true,
      slideFileKey: true,
      speechCoachTranscripts: {
        orderBy: { version: "asc" },
        select: {
          id: true,
          version: true,
          transcript: true,
          transcriptData: true,
          isFinal: true,
          createdAt: true,
          updatedAt: true,
        },
      },
    },
  });

  if (!session) {
    redirect("/speech/history");
  }

  const slides =
    session.presentationMode && session.slideFileKey
      ? await fetchSlidesForSession(session.slideFileKey, session.id)
      : null;

  const transcriptVersions = session.speechCoachTranscripts.map((item) => ({
    id: item.id,
    version: item.version,
    transcript: item.transcript,
    transcript_json:
      item.transcriptData && typeof item.transcriptData === "object"
        ? (item.transcriptData as {
            words?: Array<Record<string, unknown>>;
            interim_words?: Array<Record<string, unknown>>;
            turns?: Array<Record<string, unknown>>;
            fullTranscript?: string;
            currentTurnOrder?: number;
            duration?: number;
            transcript?: string;
          })
        : null,
    is_final: item.isFinal,
    created_at: item.createdAt.toISOString(),
    updated_at: item.updatedAt.toISOString(),
  }));
  const activeVersionId =
    transcriptVersions.length > 0
      ? transcriptVersions[transcriptVersions.length - 1].id
      : null;
  const initialTranscripts = {
    success: true,
    message: "Transcript versions hydrated",
    session_id: session.id,
    active_version_id: activeVersionId,
    max_versions: MAX_TRANSCRIPT_VERSIONS,
    remaining_versions: Math.max(
      0,
      MAX_TRANSCRIPT_VERSIONS - transcriptVersions.length
    ),
    data: transcriptVersions,
  };

  return (
    <div className="space-y-6">
      <SpeechSessionWorkspace
        sessionId={session.id}
        started={Boolean(session.started)}
        initialScript={session.script}
        cluster={session.cluster}
        jobRole={session.jobRole}
        initialTranscripts={initialTranscripts}
        fromLesson={fromLesson}
        curriculumClassId={curriculumClassId}
        curriculumLessonId={curriculumLessonId}
        returnTo={returnTo}
        presentationMode={session.presentationMode}
        slides={slides}
      />
    </div>
  );
}
