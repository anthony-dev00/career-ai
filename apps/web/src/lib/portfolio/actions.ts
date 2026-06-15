"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getUser } from "@/lib/auth/server";
import type { PortfolioItemType, PortfolioShareScope, PortfolioSuggestion } from "./types";
import { randomUUID } from "crypto";

// ─── Helpers ──────────────────────────────────────────────

async function requireUserId(): Promise<string> {
  const { userId } = await getUser();
  if (!userId) throw new Error("Unauthorized");
  return userId;
}

async function upsertSettingsSentinel(
  userId: string,
  patch: { shareScope?: PortfolioShareScope; publicToken?: string | null }
) {
  const existing = await prisma.studentPortfolioItem.findFirst({
    where: {
      studentId: userId,
      itemType: "CUSTOM",
      content: { path: ["__isSettings"], equals: true },
    },
  });

  if (existing) {
    const prev = (existing.content ?? {}) as Record<string, unknown>;
    await prisma.studentPortfolioItem.update({
      where: { id: existing.id },
      data: { content: { ...prev, ...patch } },
    });
  } else {
    await prisma.studentPortfolioItem.create({
      data: {
        studentId: userId,
        itemType: "CUSTOM",
        title: "__portfolio_settings__",
        content: {
          __isSettings: true,
          shareScope: "private",
          publicToken: null,
          ...patch,
        },
      },
    });
  }
}

// ─── Actions ──────────────────────────────────────────────
async function getNextSortOrder(userId: string) {
  const items = await prisma.studentPortfolioItem.findMany({
    where: { studentId: userId },
    select: { content: true },
  });

  return (
    items.reduce((max, item) => {
      const order = (item.content as Record<string, unknown> | null)?.sortOrder;
      return typeof order === "number" ? Math.max(max, order) : max;
    }, -1) + 1
  );
}

export async function addPortfolioItem(suggestion: PortfolioSuggestion) {
  const userId = await requireUserId();

  // Guard: at least one source ID must be present to perform a meaningful
  // duplicate check. Without one the where clause would match any existing
  // item and incorrectly block the addition.
  const hasSourceId =
    suggestion.cvSessionId || suggestion.speechSessionId || suggestion.lessonId;

  if (hasSourceId) {
    const hasSourceRef = suggestion.cvSessionId || suggestion.speechSessionId || suggestion.lessonId;
    const existing = await prisma.studentPortfolioItem.findFirst({
      where: {
        studentId: userId,
        ...(hasSourceRef
          ? {
              OR: [
                suggestion.cvSessionId ? { cvSessionId: suggestion.cvSessionId } : null,
                suggestion.speechSessionId ? { speechSessionId: suggestion.speechSessionId } : null,
                suggestion.lessonId ? { lessonId: suggestion.lessonId } : null,
              ].filter((x): x is NonNullable<typeof x> => x !== null),
            }
          : { id: "__never_match__" }),
      },
    });
    if (existing) {
      return { ok: false, error: "Item already added" };
    }
  }

  const sortOrder = await getNextSortOrder(userId);

  await prisma.studentPortfolioItem.create({
    data: {
      studentId: userId,
      itemType: suggestion.itemType,
      title: suggestion.title,
      description: suggestion.description,
      lessonId: suggestion.lessonId ?? null,
      cvSessionId: suggestion.cvSessionId ?? null,
      speechSessionId: suggestion.speechSessionId ?? null,
      content: {
        snippet: suggestion.previewSnippet ?? undefined,
        score: suggestion.sourceScore ?? undefined,
        sortOrder,
      },
      featured: false,
    },
  });

  revalidatePath("/portfolio");
  return { ok: true };
}

export async function addCustomPortfolioItem(data: {
  title: string;
  description?: string;
  itemType: PortfolioItemType;
  content?: Record<string, unknown>;
}) {
  const userId = await requireUserId();
  const { __isSettings: _isSettings, shareScope: _shareScope, publicToken: _publicToken, ...safeContent } = data.content ?? {};

  const sortOrder = await getNextSortOrder(userId);

  await prisma.studentPortfolioItem.create({
    data: {
      studentId: userId,
      itemType: data.itemType,
      title: data.title,
      description: data.description ?? null,
      content: { ...safeContent, sortOrder },
      featured: false,
    },
  });

  revalidatePath("/portfolio");
  return { ok: true };
}

export async function removePortfolioItem(itemId: string) {
  const userId = await requireUserId();

  await prisma.studentPortfolioItem.deleteMany({
    where: { id: itemId, studentId: userId },
  });

  revalidatePath("/portfolio");
  return { ok: true };
}

export async function toggleFeatured(itemId: string, featured: boolean) {
  const userId = await requireUserId();

  await prisma.studentPortfolioItem.updateMany({
    where: { id: itemId, studentId: userId },
    data: { featured },
  });

  revalidatePath("/portfolio");
  return { ok: true };
}

export async function reorderPortfolioItems(orderedIds: string[]) {
  const userId = await requireUserId();

  const items = await prisma.studentPortfolioItem.findMany({
    where: { studentId: userId, id: { in: orderedIds } },
  });
  if (items.length !== orderedIds.length) {
    return { ok: false, error: "Invalid item IDs" };
  }

  // Use a transaction so a partial failure doesn't leave sort order inconsistent
  await prisma.$transaction(
    orderedIds.map((id, index) => {
      const item = items.find((i) => i.id === id)!;
      const prev = (item.content ?? {}) as Record<string, unknown>;
      return prisma.studentPortfolioItem.update({
        where: { id },
        data: { content: { ...prev, sortOrder: index } },
      });
    })
  );

  revalidatePath("/portfolio");
  return { ok: true };
}

export async function updateShareSettings(shareScope: PortfolioShareScope) {
  const userId = await requireUserId();

  let publicToken: string | null = null;
  if (shareScope === "public") {
    const existing = await prisma.studentPortfolioItem.findFirst({
      where: {
        studentId: userId,
        itemType: "CUSTOM",
        content: { path: ["__isSettings"], equals: true },
      },
    });
    const prev = (existing?.content ?? {}) as Record<string, unknown>;
    publicToken = (prev.publicToken as string) ?? randomUUID();
  }

  await upsertSettingsSentinel(userId, { shareScope, publicToken });

  revalidatePath("/portfolio");
  return { ok: true, publicToken };
}
