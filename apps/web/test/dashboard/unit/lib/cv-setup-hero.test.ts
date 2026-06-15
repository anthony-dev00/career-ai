import { beforeEach, describe, expect, it, vi } from "vitest";

const mockPrisma = vi.hoisted(() => ({
  cVBuilderDraft: {
    count: vi.fn(),
    findFirst: vi.fn(),
  },
  cVAnalysisSession: {
    count: vi.fn(),
    findFirst: vi.fn(),
  },
  cVAnalysisData: {
    aggregate: vi.fn(),
  },
}));

vi.mock("@/lib/prisma", () => ({
  prisma: mockPrisma,
}));

import { getCVBuilderSetupHeroSummary } from "@/lib/cv/setup-hero";

describe("getCVBuilderSetupHeroSummary", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("builds Resume Builder hero metrics from backend draft persistence", async () => {
    mockPrisma.cVBuilderDraft.count.mockResolvedValue(2);
    mockPrisma.cVBuilderDraft.findFirst.mockResolvedValue({
      title: "Backend Resume",
    });

    const summary = await getCVBuilderSetupHeroSummary("user-1");

    expect(mockPrisma.cVBuilderDraft.count).toHaveBeenCalledWith({
      where: { userId: "user-1" },
    });
    expect(mockPrisma.cVBuilderDraft.findFirst).toHaveBeenCalledWith({
      where: { userId: "user-1" },
      orderBy: { updatedAt: "desc" },
      select: { title: true },
    });
    expect(summary.metrics).toEqual([
      { label: "Drafts", value: "2 drafts" },
      { label: "Latest", value: "Backend Resume" },
      { label: "Builder", value: "13 sections" },
      { label: "History", value: "2 saved" },
    ]);
  });
});
