import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { NextRequest, NextResponse } from "next/server";

import { getServerSession } from "@/lib/auth/server";
import { prisma } from "@/lib/prisma";
import { downloadBufferFromR2 } from "@/lib/r2-client";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const execFileAsync = promisify(execFile);
const PDFTOPPM_TIMEOUT_MS = 30_000;

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { sessionId } = await context.params;
    const userId = session.user.id;

    const speechSession = await prisma.speechCoachSession.findFirst({
      where: { id: sessionId, userId },
      select: { id: true, slideFileKey: true },
    });

    if (!speechSession) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (!speechSession.slideFileKey) {
      return NextResponse.json({ images: [] });
    }

    const pdfBuffer = await downloadBufferFromR2(speechSession.slideFileKey);

    const workDir = await mkdtemp(join(tmpdir(), "slides-"));
    try {
      const pdfPath = join(workDir, "slides.pdf");
      await writeFile(pdfPath, pdfBuffer);

      try {
        await execFileAsync("pdftoppm", [
          "-jpeg",
          "-r", "96",
          pdfPath,
          join(workDir, "page"),
        ], { timeout: PDFTOPPM_TIMEOUT_MS });
      } catch (err) {
        if ((err as NodeJS.ErrnoException)?.code === "ENOENT") {
          throw new Error(
            "pdftoppm not found. Install poppler-utils (macOS: `brew install poppler`).",
          );
        }
        throw err;
      }

      const files = (await readdir(workDir))
        .filter((f) => f.startsWith("page") && f.endsWith(".jpg"))
        .sort();

      const images = await Promise.all(
        files.map(async (file) => {
          const buf = await readFile(join(workDir, file));
          return `data:image/jpeg;base64,${buf.toString("base64")}`;
        }),
      );

      return NextResponse.json({ images });
    } finally {
      await rm(workDir, { recursive: true, force: true });
    }
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to render slide images.",
      logTag: "[api/speech/sessions/:sessionId/slide-images][GET]",
    });
  }
}
