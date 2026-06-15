import { NextRequest, NextResponse } from "next/server";
import { getUser } from "@/utils/auth";
import { prisma } from "@/lib/prisma";
import { validateClassAccess } from "@/lib/curriculum/helpers";
import { apiErrorResponse } from "@/lib/server/api-errors";

type Params = { params: Promise<{ classId: string }> };

export async function GET(_req: NextRequest, { params }: Params) {
  try {
    const { userId, session } = await getUser();
    const organizationId = session?.user?.organizationId;

    const auth = await validateClassAccess(userId, organizationId);
    if (!auth.authorized) {
      return auth.response;
    }

    const { classId } = await params;

    const targetClass = await prisma.class.findUnique({
      where: { id: classId },
      select: { organizationId: true, teacherId: true, isActive: true, name: true },
    });

    if (!targetClass || targetClass.organizationId !== organizationId || !targetClass.isActive) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }

    if (auth.role === "TEACHER" && targetClass.teacherId !== userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const enrollments = await prisma.classEnrollment.findMany({
      where: { classId, isActive: true },
      include: { student: { select: { name: true, email: true } } },
      orderBy: { enrolledAt: "asc" },
    });

    const rows = [
      ["Name", "Email", "Status", "Enrolled At"],
      ...enrollments.map((e) => [
        e.student.name ?? "",
        e.student.email,
        "Active",
        new Date(e.enrolledAt).toISOString().split("T")[0] ?? "",
      ]),
    ];

    const csv = rows
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const slug = targetClass.name.toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
    const filename = `students-${slug}-${new Date().toISOString().split("T")[0]}.csv`;

    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to export students.",
      logTag: "[GET /curriculum/classes/[classId]/students/export]",
    });
  }
}
