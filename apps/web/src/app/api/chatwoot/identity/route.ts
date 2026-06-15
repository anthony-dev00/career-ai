import { NextResponse } from "next/server";

import { getServerSession } from "@/lib/auth/server";
import {
  chatwootIdentifierHash,
  getChatwootPublicConfig,
} from "@/lib/help/chatwoot-identity";

export const runtime = "nodejs";

// Returns everything the client widget needs to mount + identify the
// signed-in user. Public token + base URL travel client-side anyway
// (they go into the <script src>); the HMAC is the one piece that
// actually has to come from a server endpoint per request.
export async function GET() {
  const session = await getServerSession();
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const pub = getChatwootPublicConfig();
  if (!pub) {
    return NextResponse.json(
      { error: "Live Chat is not configured" },
      { status: 503 },
    );
  }

  const identifier = session.user.id;
  const identifierHash = chatwootIdentifierHash(identifier);
  if (!identifierHash) {
    return NextResponse.json(
      { error: "Chatwoot HMAC token is not configured" },
      { status: 503 },
    );
  }

  return NextResponse.json({
    baseUrl: pub.baseUrl,
    websiteToken: pub.websiteToken,
    identifier,
    identifierHash,
    name: session.user.name ?? "",
    email: session.user.email ?? "",
  });
}
