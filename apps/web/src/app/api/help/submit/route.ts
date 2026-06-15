import { NextResponse } from "next/server";

import { createRateLimiter, getClientIp } from "@/lib/auth/rate-limit";
import { getServerSession } from "@/lib/auth/server";
import {
  HELP_GENERAL_EXTENSIONS,
  HELP_GENERAL_MIME_TYPES,
  HELP_IMAGE_EXTENSIONS,
  HELP_IMAGE_MIME_TYPES,
  HELP_MAX_FILES,
  HELP_MAX_FILE_BYTES,
  HELP_MAX_TOTAL_BYTES,
  HELP_MESSAGE_MAX,
  HELP_MESSAGE_MIN,
  HELP_RATE_LIMIT_TOKENS,
  HELP_RATE_LIMIT_WINDOW_MS,
  HELP_TITLE_MAX,
  HELP_TITLE_MIN,
} from "@/lib/help/constants";
import { HelpServiceUnavailable, submitHelp } from "@/lib/help/submit";
import {
  HELP_CATEGORIES,
  type HelpAttachment,
  type HelpCategory,
} from "@/lib/help/types";
import { logger } from "@/lib/logger";
import { apiErrorResponse } from "@/lib/server/api-errors";

export const runtime = "nodejs";

// Two limiters, one per category. Separate buckets so a user
// flooding feature requests doesn't lock themselves out of filing a
// legitimate bug. Actual numbers live in lib/help/constants.ts —
// see HELP_RATE_LIMIT_TOKENS / HELP_RATE_LIMIT_WINDOW_MS so this
// stays in sync if the bucket size is retuned.
const featureLimiter = createRateLimiter("help/submit/feature_request", {
  maxTokens: HELP_RATE_LIMIT_TOKENS,
  windowMs: HELP_RATE_LIMIT_WINDOW_MS,
});
const bugLimiter = createRateLimiter("help/submit/bug", {
  maxTokens: HELP_RATE_LIMIT_TOKENS,
  windowMs: HELP_RATE_LIMIT_WINDOW_MS,
});

function limiterFor(category: HelpCategory) {
  return category === "feature_request" ? featureLimiter : bugLimiter;
}

// Feature requests get a tighter allowlist — Slack post serves as
// the storage layer, and we don't want PDFs/text logs piling into a
// product-team channel. Bug reports allow logs + PDFs so engineers
// have repro context.
function allowlistFor(category: HelpCategory): {
  mime: ReadonlySet<string>;
  ext: ReadonlySet<string>;
  label: string;
} {
  if (category === "feature_request") {
    return {
      mime: HELP_IMAGE_MIME_TYPES,
      ext: HELP_IMAGE_EXTENSIONS,
      label: "PNG, JPEG, GIF, WebP",
    };
  }
  return {
    mime: HELP_GENERAL_MIME_TYPES,
    ext: HELP_GENERAL_EXTENSIONS,
    label: "PNG, JPEG, GIF, WebP, PDF, TXT",
  };
}

function fileExtension(name: string): string {
  const idx = name.lastIndexOf(".");
  return idx < 0 ? "" : name.slice(idx).toLowerCase();
}

function isCategory(v: unknown): v is HelpCategory {
  return (
    typeof v === "string" && (HELP_CATEGORIES as readonly string[]).includes(v)
  );
}

export async function POST(request: Request) {
  try {
    const session = await getServerSession();
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const contentLengthHeader = request.headers.get("content-length");
    if (contentLengthHeader) {
      const claimed = Number.parseInt(contentLengthHeader, 10);
      if (
        Number.isFinite(claimed) &&
        claimed > Math.floor(HELP_MAX_TOTAL_BYTES * 1.1)
      ) {
        return NextResponse.json(
          { error: "Request body too large" },
          { status: 413 },
        );
      }
    }

    const form = await request.formData();
    const categoryRaw = form.get("category");
    if (!isCategory(categoryRaw)) {
      return NextResponse.json(
        { error: "Invalid category" },
        { status: 400 },
      );
    }
    const category = categoryRaw;

    // Rate limit AFTER category validation so an invalid-category
    // request can't drain a real bucket. Keyed per-user so two
    // sessions on the same IP don't fight each other.
    const rl = await limiterFor(category).check(`user:${session.user.id}`);
    if (!rl.allowed) {
      return NextResponse.json(
        {
          error: `Too many ${category === "feature_request" ? "feature requests" : "bug reports"}. Please slow down.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(Math.ceil(rl.retryAfterMs / 1000)) },
        },
      );
    }

    const titleRaw = form.get("title");
    const messageRaw = form.get("message");
    const title = typeof titleRaw === "string" ? titleRaw.trim() : "";
    const message = typeof messageRaw === "string" ? messageRaw.trim() : "";

    if (title.length < HELP_TITLE_MIN || title.length > HELP_TITLE_MAX) {
      return NextResponse.json(
        {
          error: `Title must be ${HELP_TITLE_MIN}–${HELP_TITLE_MAX} characters`,
        },
        { status: 400 },
      );
    }
    if (
      message.length < HELP_MESSAGE_MIN ||
      message.length > HELP_MESSAGE_MAX
    ) {
      return NextResponse.json(
        {
          error: `Message must be ${HELP_MESSAGE_MIN}–${HELP_MESSAGE_MAX} characters`,
        },
        { status: 400 },
      );
    }

    const allow = allowlistFor(category);
    const fileEntries = form.getAll("attachments");
    const files: File[] = fileEntries.filter(
      (e): e is File => e instanceof File && e.size > 0,
    );

    if (files.length > HELP_MAX_FILES) {
      return NextResponse.json(
        { error: `Up to ${HELP_MAX_FILES} attachments allowed` },
        { status: 400 },
      );
    }

    let total = 0;
    for (const f of files) {
      if (f.size > HELP_MAX_FILE_BYTES) {
        return NextResponse.json(
          { error: `"${f.name}" exceeds 10 MB` },
          { status: 400 },
        );
      }
      const ext = fileExtension(f.name);
      if (!allow.ext.has(ext) || !allow.mime.has(f.type)) {
        return NextResponse.json(
          {
            error: `"${f.name}" has an unsupported file type. Allowed: ${allow.label}.`,
          },
          { status: 400 },
        );
      }
      total += f.size;
    }
    if (total > HELP_MAX_TOTAL_BYTES) {
      return NextResponse.json(
        { error: "Total attachment size exceeds 15 MB" },
        { status: 400 },
      );
    }

    const attachments: HelpAttachment[] = [];
    for (const f of files) {
      attachments.push({
        filename: f.name,
        contentType: f.type,
        bytes: Buffer.from(await f.arrayBuffer()),
      });
    }

    const submitter = {
      id: session.user.id,
      name: session.user.name ?? "Unknown user",
      email: session.user.email ?? "unknown@user",
      ip: getClientIp(request),
    };

    try {
      await submitHelp({
        category,
        title,
        message,
        attachments,
        submitter,
      });
    } catch (err) {
      if (err instanceof HelpServiceUnavailable) {
        return NextResponse.json(
          { error: `${err.service} is not configured` },
          { status: 503 },
        );
      }
      logger.error(
        { err, category, userId: session.user.id },
        "[help/submit] downstream failure",
      );
      return NextResponse.json(
        { error: "Failed to submit. Please try again." },
        { status: 502 },
      );
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Failed to submit.",
      logTag: "[help/submit]",
    });
  }
}
