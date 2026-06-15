import { NextRequest, NextResponse } from "next/server";
import { PortfolioItemType } from "@thorneai/db";
import { z } from "zod";

import { getServerSession } from "@/lib/auth/server";
import {
  buildPortfolioCreateData,
  PortfolioRequestError,
  serializePortfolioItem,
} from "@/lib/portfolio/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const optionalNullableTrimmedString = z
  .union([z.string().trim().max(2000), z.null(), z.undefined()])
  .transform((value) => {
    if (typeof value === "undefined") {
      return undefined;
    }

    if (value === null) {
      return null;
    }

    return value.length > 0 ? value : null;
  });

const optionalTrimmedTitle = z
  .union([z.string().trim().min(1).max(200), z.undefined()])
  .transform((value) => value ?? undefined);

const createPortfolioItemSchema = z.object({
  itemType: z.nativeEnum(PortfolioItemType),
  title: optionalTrimmedTitle,
  description: optionalNullableTrimmedString,
  lessonId: z.string().trim().min(1).optional(),
  cvSessionId: z.string().trim().min(1).optional(),
  speechSessionId: z.string().trim().min(1).optional(),
  interviewSessionId: z.string().trim().min(1).optional(),
  simulationRunId: z.string().trim().min(1).optional(),
  content: z.unknown().optional(),
});

export async function GET() {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const items = await prisma.studentPortfolioItem.findMany({
      where: { studentId: session.user.id },
      orderBy: [{ featured: "desc" }, { createdAt: "desc" }],
    });

    return NextResponse.json(
      { data: items.map((item) => serializePortfolioItem(item)) },
      { status: 200 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to load portfolio items.",
      logTag: "[portfolio][GET]",
    });
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const parsed = createPortfolioItemSchema.safeParse(body ?? {});

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const createData = await buildPortfolioCreateData(session.user.id, parsed.data);
    const item = await prisma.studentPortfolioItem.create({
      data: createData,
    });

    return NextResponse.json(
      { data: serializePortfolioItem(item) },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof PortfolioRequestError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }

    return apiErrorResponse(error, {
      fallbackMessage: "Unable to create portfolio item.",
      logTag: "[portfolio][POST]",
    });
  }
}
