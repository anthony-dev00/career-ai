import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { getServerSession } from "@/lib/auth/server";
import { serializePortfolioItem } from "@/lib/portfolio/server";
import { prisma } from "@/lib/prisma";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const optionalTitle = z
  .union([z.string().trim().min(1).max(200), z.undefined()])
  .transform((value) => value ?? undefined);

const optionalDescription = z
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

const updatePortfolioItemSchema = z
  .object({
    title: optionalTitle,
    description: optionalDescription,
    featured: z.boolean().optional(),
  })
  .refine((value) => {
    return (
      typeof value.title !== "undefined" ||
      typeof value.description !== "undefined" ||
      typeof value.featured !== "undefined"
    );
  }, "At least one field must be provided.");

type Params = { params: Promise<{ id: string }> };

export async function PUT(request: NextRequest, { params }: Params) {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json().catch(() => null);
    const parsed = updatePortfolioItemSchema.safeParse(body ?? {});

    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request", details: parsed.error.flatten() },
        { status: 400 },
      );
    }

    const { id } = await params;

    const existing = await prisma.studentPortfolioItem.findFirst({
      where: {
        id,
        studentId: session.user.id,
      },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Portfolio item not found" }, { status: 404 });
    }

    const updated = await prisma.studentPortfolioItem.update({
      where: { id: existing.id },
      data: {
        ...(typeof parsed.data.title !== "undefined" && { title: parsed.data.title }),
        ...(typeof parsed.data.description !== "undefined" && {
          description: parsed.data.description,
        }),
        ...(typeof parsed.data.featured !== "undefined" && {
          featured: parsed.data.featured,
        }),
      },
    });

    return NextResponse.json(
      { data: serializePortfolioItem(updated) },
      { status: 200 },
    );
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to update portfolio item.",
      logTag: "[portfolio/[id]][PUT]",
    });
  }
}

export async function DELETE(_request: NextRequest, { params }: Params) {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { id } = await params;
    const existing = await prisma.studentPortfolioItem.findFirst({
      where: {
        id,
        studentId: session.user.id,
      },
      select: { id: true },
    });

    if (!existing) {
      return NextResponse.json({ error: "Portfolio item not found" }, { status: 404 });
    }

    await prisma.studentPortfolioItem.delete({
      where: { id: existing.id },
    });

    return NextResponse.json({ data: { id: existing.id } }, { status: 200 });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to delete portfolio item.",
      logTag: "[portfolio/[id]][DELETE]",
    });
  }
}
