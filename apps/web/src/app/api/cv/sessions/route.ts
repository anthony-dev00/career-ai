import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";

import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { getR2Client, getR2BucketName } from "@/lib/r2-client";
import { consumeCredits } from "@/lib/server/credits";
import { getMembershipForUser } from "@/lib/server/organizations";
import {
  buildConcurrencyLimitErrorPayload,
  buildRateLimitErrorPayload,
  ConcurrencyLimitError,
  ContractExpiredError,
  MemberSuspendedError,
  PoolExhaustedError,
  RateLimitError,
  UserCapReachedError,
} from "@/lib/credits/errors";
import { logger } from "@/lib/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

export async function POST(request: NextRequest) {
  const session = await getServerSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const userId = session.user.id;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Invalid form data" }, { status: 400 });
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "No file provided" }, { status: 400 });
  }

  if (file.type !== "application/pdf") {
    return NextResponse.json({ error: "Only PDF files are supported" }, { status: 400 });
  }

  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: "File size must be less than 10MB" }, { status: 413 });
  }

  const targetRole = (formData.get("target_role") as string | null) ?? null;
  const targetFocus = (formData.get("target_focus") as string | null) ?? null;

  try {
    const membership = await getMembershipForUser(
      userId,
      session.user.organizationId ?? undefined,
    );
    const organizationId = membership.organizationId;

    await consumeCredits({
      userId,
      organizationId,
      feature: "cv_analysis",
      description: "CV analysis preflight (no charge)",
      amountOverride: 0,
    });

    const fileBytes = Buffer.from(await file.arrayBuffer());
    const pdfHash = crypto.createHash("sha256").update(fileBytes).digest("hex");

    // Return existing completed session for the same PDF + role + focus
    const existing = await prisma.cVAnalysisSession.findFirst({
      where: {
        userId,
        organizationId,
        pdfHash,
        targetRole: targetRole ?? null,
        targetFocus: targetFocus ?? null,
        status: "completed",
      },
      orderBy: { createdAt: "desc" },
    });

    if (existing) {
      return NextResponse.json(
        { success: true, message: "CV analysis session created successfully", session_id: existing.id },
        { status: 200 },
      );
    }

    // Upload to R2
    const r2 = getR2Client();
    const bucket = getR2BucketName();
    if (!r2 || !bucket) {
      return NextResponse.json({ error: "Storage not configured" }, { status: 500 });
    }

    const safeFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const fileKey = `cv-uploads/${userId}/${Date.now()}-${safeFileName}`;

    await r2.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: fileKey,
        Body: fileBytes,
        ContentType: "application/pdf",
        ContentDisposition: `attachment; filename="${safeFileName}"`,
      }),
    );

    const cvSession = await prisma.cVAnalysisSession.create({
      data: {
        userId,
        organizationId,
        fileUrl: fileKey,
        fileName: file.name,
        fileSize: file.size,
        pdfHash,
        targetRole,
        targetFocus,
        status: "pending",
      },
    });

    return NextResponse.json(
      { success: true, message: "CV analysis session created successfully", session_id: cvSession.id },
      { status: 201 },
    );
  } catch (error) {
    if (error instanceof ContractExpiredError) {
      return NextResponse.json(
        { error: error.message, code: "CONTRACT_EXPIRED", expiredDate: error.expiredDate },
        { status: 403 },
      );
    }
    if (error instanceof MemberSuspendedError) {
      return NextResponse.json(
        { error: error.message, code: "MEMBER_SUSPENDED" },
        { status: 403 },
      );
    }
    if (error instanceof ConcurrencyLimitError) {
      return NextResponse.json(buildConcurrencyLimitErrorPayload(error), { status: 429 });
    }
    if (error instanceof RateLimitError) {
      return NextResponse.json(buildRateLimitErrorPayload(error), { status: 429 });
    }
    if (error instanceof PoolExhaustedError) {
      return NextResponse.json(
        { error: "POOL_EXHAUSTED", message: error.message },
        { status: 402 },
      );
    }
    if (error instanceof UserCapReachedError) {
      return NextResponse.json(
        { error: "USER_CAP_REACHED", message: error.message, resetsAt: error.resetsAt?.toISOString() ?? null },
        { status: 429 },
      );
    }
    if (error instanceof Error && error.message === "INSUFFICIENT_CREDITS") {
      return NextResponse.json(
        { error: "Your Thorne Token balance is overdrawn. Top up before starting a new resume analysis." },
        { status: 402 },
      );
    }

    logger.error(
      { error: error instanceof Error ? error.message : String(error) },
      "[api/cv/sessions][POST] unhandled error",
    );
    return NextResponse.json({ error: "Failed to create CV analysis session" }, { status: 500 });
  }
}
