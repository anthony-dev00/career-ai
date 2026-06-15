import { NextRequest, NextResponse } from "next/server";

import { isUnitUnlocked } from "@/lib/curriculum/unlock";
import { prisma } from "@/lib/prisma";
import type { UnitUnlockResponse } from "@/lib/curriculum/types";
import { getUser } from "@/utils/auth";

export async function GET(
  _req: NextRequest,
  {
    params,
  }: { params: Promise<{ classId: string; unitId: string }> },
) {
  const { userId } = await getUser();
  if (!userId) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { classId, unitId } = await params;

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

  const result = await isUnitUnlocked(userId, classId, unitId);
  if (result === null) {
    return NextResponse.json({ error: "Unit not found" }, { status: 404 });
  }

  const data: UnitUnlockResponse = { isUnlocked: result };
  return NextResponse.json({ data }, { status: 200 });
}
