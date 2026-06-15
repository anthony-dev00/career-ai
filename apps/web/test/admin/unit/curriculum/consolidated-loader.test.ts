import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Prisma is mocked at module boundary — we never want loader unit tests
// to touch a real DB. The findMany / $queryRaw stubs return canned
// shapes so the assertion target is the loader's *post-fetch* logic
// (persona-gating, mapping, cuid pre-check), not query construction.
vi.mock("@/lib/prisma", () => {
  const prisma = {
    curriculumDoc: { findUnique: vi.fn() },
    curriculumDocVersion: { findMany: vi.fn() },
    curriculumDocBranch: { findMany: vi.fn() },
    curriculumLesson: { findUnique: vi.fn() },
    curriculumTemplate: { findUnique: vi.fn() },
    curriculumUnit: { findMany: vi.fn() },
    user: { findMany: vi.fn() },
    $queryRaw: vi.fn(),
  };
  return { prisma };
});

vi.mock("@thorneai/db", () => ({
  materializeDoc: vi.fn(),
  // Prisma.sql is invoked as a tagged template literal in the source —
  // give it back a sentinel object so the $queryRaw mock can still be
  // called without exploding on the real Prisma.sql expectation.
  Prisma: {
    sql: (parts: TemplateStringsArray, ..._values: unknown[]) => ({
      __sql: parts.join("?"),
    }),
  },
}));

vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));

const { loadConsolidatedDoc } = await import(
  "@/components/curriculum/admin-docs/consolidated/loader"
);

async function getPrismaMock() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    curriculumDoc: { findUnique: ReturnType<typeof vi.fn> };
    curriculumDocVersion: { findMany: ReturnType<typeof vi.fn> };
    curriculumDocBranch: { findMany: ReturnType<typeof vi.fn> };
    user: { findMany: ReturnType<typeof vi.fn> };
    $queryRaw: ReturnType<typeof vi.fn>;
  };
}

async function getMaterializeMock() {
  const mod = await import("@thorneai/db");
  return mod.materializeDoc as ReturnType<typeof vi.fn>;
}

// Realistic-looking cuid (25 lowercase alphanumerics).
const DOC_ID = "ckxyz1234567890abcdefghij";
const AUTHOR_ID = "user_abcdefghijklmnopqrstu";

function seedPrismaHappyPath(prisma: Awaited<ReturnType<typeof getPrismaMock>>) {
  prisma.curriculumDoc.findUnique.mockResolvedValue({
    id: DOC_ID,
    scope: "MASTER",
    targetType: "other",
    targetId: "target-1",
    latestContentHash: "abcdef1234567890",
    latestStateVector: Buffer.from([1, 2, 3]),
    parentStateVector: null,
    parentDocId: null,
    createdAt: new Date("2026-04-01T00:00:00.000Z"),
    updatedAt: new Date("2026-04-02T00:00:00.000Z"),
  });
  prisma.curriculumDocVersion.findMany.mockResolvedValue([]);
  prisma.curriculumDocBranch.findMany.mockResolvedValue([]);
  // $queryRaw is called twice (updates, then snapshots). Return updates
  // first, snapshots second — `mockImplementation` keyed by call order.
  prisma.$queryRaw
    .mockResolvedValueOnce([
      {
        id: "update-1",
        created_at: new Date("2026-04-02T12:00:00.000Z"),
        kind: "HUMAN",
        author_id: AUTHOR_ID,
        branch_id: null,
        summary: "manual edit",
        size: 1234n,
      },
    ])
    .mockResolvedValueOnce([
      {
        id: "snap-1",
        created_at: new Date("2026-04-02T12:00:01.000Z"),
        branch_id: null,
        state_vector: Buffer.from([9, 9, 9]),
        content_hash: "snaphash1",
        blob_bytes: 56789n,
      },
    ]);
  prisma.user.findMany.mockResolvedValue([
    { id: AUTHOR_ID, name: "Internal Staff", email: "staff@thorne.internal" },
  ]);
}

describe("loadConsolidatedDoc — persona gating", () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    const prisma = await getPrismaMock();
    seedPrismaHappyPath(prisma);
    const materializeDoc = await getMaterializeMock();
    materializeDoc.mockResolvedValue([
      { type: "p", children: [{ text: "body" }] },
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns null without touching Prisma for malformed docIds", async () => {
    const prisma = await getPrismaMock();
    const result = await loadConsolidatedDoc("not-a-cuid", { kind: "admin" });
    expect(result).toBeNull();
    expect(prisma.curriculumDoc.findUnique).not.toHaveBeenCalled();
  });

  it("returns null when the doc is missing", async () => {
    const prisma = await getPrismaMock();
    prisma.curriculumDoc.findUnique.mockResolvedValueOnce(null);
    const result = await loadConsolidatedDoc(DOC_ID, { kind: "admin" });
    expect(result).toBeNull();
  });

  it("populates authorName + authorEmail for admin persona", async () => {
    const prisma = await getPrismaMock();
    const result = await loadConsolidatedDoc(DOC_ID, { kind: "admin" });
    expect(result).not.toBeNull();
    expect(result!.updates).toHaveLength(1);
    expect(result!.updates[0]).toMatchObject({
      authorId: AUTHOR_ID,
      authorName: "Internal Staff",
      authorEmail: "staff@thorne.internal",
      size: 1234,
    });
    // Admin path *should* query the user table.
    expect(prisma.user.findMany).toHaveBeenCalledTimes(1);
  });

  it("strips author identity for teacher persona", async () => {
    const prisma = await getPrismaMock();
    const result = await loadConsolidatedDoc(DOC_ID, {
      kind: "teacher",
      classId: "class-1",
      lessonId: "lesson-1",
    });
    expect(result).not.toBeNull();
    expect(result!.updates[0]).toMatchObject({
      authorId: null,
      authorName: null,
      authorEmail: null,
    });
    // The whole point: teacher pages must never reach the user table,
    // or the email shows up in SSR HTML.
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });

  it("strips author identity for org-admin persona too", async () => {
    const prisma = await getPrismaMock();
    const result = await loadConsolidatedDoc(DOC_ID, {
      kind: "org-admin",
      classId: "class-1",
      lessonId: "lesson-1",
    });
    expect(result!.updates[0].authorEmail).toBeNull();
    expect(prisma.user.findMany).not.toHaveBeenCalled();
  });

  it("coerces snapshot blob_bytes bigint into a JS number", async () => {
    const result = await loadConsolidatedDoc(DOC_ID, { kind: "admin" });
    expect(result!.snapshots[0].blobBytes).toBe(56789);
    expect(typeof result!.snapshots[0].blobBytes).toBe("number");
  });
});
