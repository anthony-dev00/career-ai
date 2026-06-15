import { NextResponse } from "next/server";

export async function GET() {
  return NextResponse.json(
    {
      error:
        "Simulation generation SSE endpoint has been retired. Use /api/simulations/realtime for Inngest realtime tokens.",
    },
    { status: 410 },
  );
}
