import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@deepgram/sdk";

import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const TOKEN_TTL_SECONDS = 3600;

export async function POST(
  _req: NextRequest,
  { params }: { params: { sessionId: string } },
) {
  const session = await getServerSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const speechSession = await prisma.speechCoachSession.findFirst({
    where: { id: params.sessionId, userId: session.user.id },
    select: { id: true },
  });
  if (!speechSession) {
    return NextResponse.json({ error: "Session not found" }, { status: 404 });
  }

  const apiKey = process.env.DEEPGRAM_API_KEY;
  if (!apiKey) {
    return NextResponse.json({ error: "Deepgram not configured" }, { status: 500 });
  }

  const deepgram = createClient(apiKey);
  const response = await deepgram.auth.grantToken({ ttl_seconds: TOKEN_TTL_SECONDS });

  if (response.error) {
    return NextResponse.json({ error: "Failed to issue token" }, { status: 502 });
  }

  const token = response.result?.access_token;
  if (!token) {
    return NextResponse.json({ error: "Failed to issue token" }, { status: 502 });
  }

  const expires_at = new Date(Date.now() + TOKEN_TTL_SECONDS * 1000).toISOString();

  return NextResponse.json({ token, expires_at });
}
