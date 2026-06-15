import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@thorneai/db", () => ({
  materializeDoc: vi.fn(),
  // `getLessonPlateForRead` calls isDocStale on class/org branches to
  // compute `upstreamHasChanges`. Default to "not stale" so tests that
  // don't care about staleness still pass; individual tests can override
  // this return value when they need to assert on the flag.
  isDocStale: vi.fn().mockResolvedValue({ stale: false, parentDocId: "p" }),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    classCurriculumLesson: {
      findFirst: vi.fn(),
    },
    curriculumDoc: {
      findFirst: vi.fn(),
    },
    curriculumLesson: {
      findUnique: vi.fn(),
    },
  };

  return { prisma };
});

vi.mock("@/lib/logger", () => ({
  logger: {
    error: vi.fn(),
  },
}));

import { getLessonPlateForRead } from "@/lib/curriculum/lesson-reader";

async function getPrismaMock() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    classCurriculumLesson: { findFirst: ReturnType<typeof vi.fn> };
    curriculumDoc: { findFirst: ReturnType<typeof vi.fn> };
    curriculumLesson: { findUnique: ReturnType<typeof vi.fn> };
  };
}

async function getMaterializeMock() {
  const mod = await import("@thorneai/db");
  return mod.materializeDoc as ReturnType<typeof vi.fn>;
}

describe("getLessonPlateForRead", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("returns the class doc when the class lesson has its own docId", async () => {
    const prisma = await getPrismaMock();
    const materializeDoc = await getMaterializeMock();

    prisma.classCurriculumLesson.findFirst.mockResolvedValue({
      docId: "class-doc-1",
      sourceLessonId: "source-1",
      classWeek: {
        classUnit: {
          classCurriculum: {
            class: {
              organizationId: "org-1",
            },
          },
        },
      },
    });
    materializeDoc.mockResolvedValue([{ type: "p", children: [{ text: "class" }] }]);

    const result = await getLessonPlateForRead({
      lessonId: "lesson-1",
      classId: "class-1",
    });

    expect(result).toEqual({
      plate: [{ type: "p", children: [{ text: "class" }] }],
      docId: "class-doc-1",
      source: "class",
      upstreamHasChanges: false,
    });
  });

  it("falls back to an organization doc before master", async () => {
    const prisma = await getPrismaMock();
    const materializeDoc = await getMaterializeMock();

    prisma.classCurriculumLesson.findFirst.mockResolvedValue({
      docId: null,
      sourceLessonId: "source-1",
      classWeek: {
        classUnit: {
          classCurriculum: {
            class: {
              organizationId: "org-1",
            },
          },
        },
      },
    });
    prisma.curriculumDoc.findFirst.mockResolvedValue({ id: "org-doc-1" });
    materializeDoc.mockResolvedValue([{ type: "p", children: [{ text: "org" }] }]);

    const result = await getLessonPlateForRead({
      lessonId: "lesson-1",
      classId: "class-1",
    });

    expect(prisma.curriculumLesson.findUnique).not.toHaveBeenCalled();
    expect(result).toEqual({
      plate: [{ type: "p", children: [{ text: "org" }] }],
      docId: "org-doc-1",
      source: "org",
      upstreamHasChanges: false,
    });
  });

  it("falls back to the master doc when no class or org doc exists", async () => {
    const prisma = await getPrismaMock();
    const materializeDoc = await getMaterializeMock();

    prisma.classCurriculumLesson.findFirst.mockResolvedValue({
      docId: null,
      sourceLessonId: "source-1",
      classWeek: {
        classUnit: {
          classCurriculum: {
            class: {
              organizationId: "org-1",
            },
          },
        },
      },
    });
    prisma.curriculumDoc.findFirst.mockResolvedValue(null);
    prisma.curriculumLesson.findUnique.mockResolvedValue({ docId: "master-doc-1" });
    materializeDoc.mockResolvedValue([{ type: "p", children: [{ text: "master" }] }]);

    const result = await getLessonPlateForRead({
      lessonId: "lesson-1",
      classId: "class-1",
    });

    expect(result).toEqual({
      plate: [{ type: "p", children: [{ text: "master" }] }],
      docId: "master-doc-1",
      source: "master",
      // Master doc has no parent → staleness is always false.
      upstreamHasChanges: false,
    });
  });

  it("returns null when the class lesson cannot be resolved", async () => {
    const prisma = await getPrismaMock();
    prisma.classCurriculumLesson.findFirst.mockResolvedValue(null);

    const result = await getLessonPlateForRead({
      lessonId: "lesson-1",
      classId: "class-1",
    });

    expect(result).toBeNull();
  });
});
