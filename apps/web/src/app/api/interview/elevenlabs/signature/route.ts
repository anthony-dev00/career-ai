import { NextRequest, NextResponse } from "next/server";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { apiErrorResponse } from "@/lib/server/api-errors";

const ELEVENLABS_API_KEY = process.env.ELEVENLABS_API_KEY;
const DEFAULT_AGENT_ID =
  process.env.ELEVENLABS_AGENT_ID ?? process.env.NEXT_PUBLIC_ELEVENLABS_AGENT_ID;
const ELEVENLABS_HOST = "api.elevenlabs.io";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface SignedUrlPayload {
  agentId?: string;
}

export async function POST(request: NextRequest) {
  if (!ELEVENLABS_API_KEY) {
    return NextResponse.json(
      { error: "ELEVENLABS_API_KEY is not configured" },
      { status: 500 },
    );
  }

  const payload = ((await request.json().catch(() => ({}))) ??
    {}) as SignedUrlPayload;
  const agentId = payload.agentId ?? DEFAULT_AGENT_ID;

  if (!agentId) {
    return NextResponse.json({ error: "agentId is required" }, { status: 400 });
  }

  const client = new ElevenLabsClient({
    apiKey: ELEVENLABS_API_KEY,
    baseUrl: `https://${ELEVENLABS_HOST}`,
  });

  try {
    const { signedUrl } = await client.conversationalAi.conversations.getSignedUrl(
      {
        agentId,
        includeConversationId: true,
      },
      {
        timeoutInSeconds: 15,
      },
    );

    return NextResponse.json({
      signedUrl,
      serverLocation: ELEVENLABS_HOST,
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to fetch ElevenLabs signed url.",
      logTag: "[ElevenLabs][signature]",
      status: 502,
      rateLimitMessage:
        "ElevenLabs rate limit reached. Please retry in a moment.",
    });
  }
}
