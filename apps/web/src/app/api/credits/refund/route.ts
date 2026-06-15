import { NextResponse } from "next/server";
import { z } from "zod";

import { refundCredits } from "@/lib/server/credits";
import { getUser } from "@/utils/auth";
import { apiErrorResponse } from "@/lib/server/api-errors";

const refundSchema = z.object({
  transactionId: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const { userId } = await getUser();
    if (!userId) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const payload = refundSchema.safeParse(await request.json());
    if (!payload.success) {
      return NextResponse.json(
        { error: "Invalid payload", details: payload.error.flatten() },
        { status: 400 },
      );
    }

    await refundCredits(payload.data.transactionId);
    return NextResponse.json({ success: true });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to refund credits.",
      logTag: "[credits/refund]",
    });
  }
}
