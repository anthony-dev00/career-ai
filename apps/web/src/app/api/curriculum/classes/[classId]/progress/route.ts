import { NextRequest, NextResponse } from "next/server";

import { getStudentProgress } from "@/lib/curriculum/progress";
import { prisma } from "@/lib/prisma";
import { getUser } from "@/utils/auth";

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ classId: string }> },
) {
  const { userId } = await getUser();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { classId } = await params;

  const enrollment = await prisma.classEnrollment.findUnique({
    where: { classId_studentId: { classId, studentId: userId } },
    select: { isActive: true },
  });
  if (!enrollment?.isActive) {
    return NextResponse.json(
      { error: "Not a member of this class" },
      { status: 403 },
    );
  }

  const data = await getStudentProgress(userId, classId);

  if (!data) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  return NextResponse.json({ data }, { status: 200 });
}
