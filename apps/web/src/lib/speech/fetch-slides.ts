import { z } from "zod";

import { logger } from "@/lib/logger";

const slideSchema = z.object({
  slide_number: z.number(),
  title: z.string(),
  text: z.string(),
});

export type SlideContent = z.infer<typeof slideSchema>;

export async function fetchSlidesForSession(
  fileKey: string,
  sessionId: string,
): Promise<SlideContent[] | null> {
  try {
    const serviceUrl = process.env.SERVICE_INTERNAL_URL ?? "http://localhost:8000";
    const url = `${serviceUrl}/speech/internal/extract-slide-text?file_key=${encodeURIComponent(fileKey)}&session_id=${encodeURIComponent(sessionId)}`;

    const res = await fetch(url, {
      headers: { "x-internal-secret": process.env.INTERNAL_SECRET ?? "" },
    });

    if (!res.ok) {
      logger.warn({ sessionId, status: res.status }, "[fetchSlides] service returned non-OK status");
      return null;
    }

    const data = (await res.json()) as { slides: unknown[] };
    const parsed = z.array(slideSchema).safeParse(data.slides);
    if (!parsed.success) {
      logger.warn({ sessionId, issues: parsed.error.issues }, "[fetchSlides] slide schema validation failed");
      return null;
    }

    return parsed.data;
  } catch (err) {
    logger.error({ err, sessionId }, "[fetchSlides] failed to fetch slide content from service");
    return null;
  }
}
