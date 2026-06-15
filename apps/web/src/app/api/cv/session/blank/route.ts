import { NextResponse } from "next/server";
import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export async function POST(request: Request) {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userRecord = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { activeOrganizationId: true, status: true },
    });

    if (!userRecord?.activeOrganizationId) {
      return NextResponse.json({ error: "Organization not found." }, { status: 400 });
    }

    let body: { cluster?: string; role?: string; curriculumLessonId?: string } = {};
    try {
      body = await request.json();
    } catch {
      // all fields are optional
    }

    const { cluster, role, curriculumLessonId } = body;

    const analysisData: Record<string, string> = {
      mode: "blank",
      ...(cluster && { cluster }),
      ...(role && { role }),
      ...(curriculumLessonId && { curriculumLessonId }),
    };

    const cvSession = await prisma.cVAnalysisSession.create({
      data: {
        userId: session.user.id,
        organizationId: userRecord.activeOrganizationId,
        status: "blank",
        fileName: "Blank Resume",
        fileUrl: "",
        fileSize: 0,
        analysis: {
          create: {
            analysisData,
          },
        },
      },
    });

    return NextResponse.json({ session_id: cvSession.id });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to create blank CV session.",
      logTag: "[api/cv/session/blank][POST]",
    });
  }
}
