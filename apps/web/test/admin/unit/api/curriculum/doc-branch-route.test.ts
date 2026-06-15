import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin/rbac/require-permission", () => ({
  requireAdminPermission: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    curriculumDocBranch: {
      findUnique: vi.fn(),
    },
  };

  return { prisma };
});

vi.mock("@thorneai/db", () => ({
  appendPlateUpdate: vi.fn(),
  materializeDoc: vi.fn(),
}));

const { PATCH } = await import(
  "@/app/api/admin/curriculum/docs/[docId]/branches/[branchId]/route"
);

async function getRequireAdminMock() {
  const mod = await import("@/lib/admin/rbac/require-permission");
  return mod.requireAdminPermission as ReturnType<typeof vi.fn>;
}

async function getPrismaMock() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    curriculumDocBranch: {
      findUnique: ReturnType<typeof vi.fn>;
    };
  };
}

async function getDocServiceMocks() {
  const mod = await import("@thorneai/db");
  return {
    appendPlateUpdate: mod.appendPlateUpdate as ReturnType<typeof vi.fn>,
    materializeDoc: mod.materializeDoc as ReturnType<typeof vi.fn>,
  };
}

function makeRequest(body: Record<string, unknown>) {
  return new Request(
    "http://localhost/api/admin/curriculum/docs/doc-1/branches/branch-1",
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    },
  );
}

describe("PATCH /api/admin/curriculum/docs/[docId]/branches/[branchId]", () => {
  beforeEach(async () => {
    vi.resetAllMocks();

    const requireAdminPermission = await getRequireAdminMock();
    requireAdminPermission.mockResolvedValue({ adminId: "admin-1" });

    const prisma = await getPrismaMock();
    prisma.curriculumDocBranch.findUnique.mockResolvedValue({
      id: "branch-1",
      docId: "doc-1",
      name: "v4-edit-20260420-120000",
      status: "OPEN",
    });

    const { appendPlateUpdate, materializeDoc } = await getDocServiceMocks();
    appendPlateUpdate.mockResolvedValue({
      noop: false,
      updateId: "update-1",
      contentHash: "hash-1",
    });
    materializeDoc.mockResolvedValue([
      { type: "p", children: [{ text: "Canonical branch content" }] },
    ]);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("writes the edit into the selected branch and returns canonical plate", async () => {
    const { appendPlateUpdate } = await getDocServiceMocks();

    const response = await PATCH(
      makeRequest({
        instructionContent: [{ type: "p", children: [{ text: "Edited branch content" }] }],
        summary: "manual fix from v4",
      }),
      {
        params: Promise.resolve({ docId: "doc-1", branchId: "branch-1" }),
      },
    );
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(appendPlateUpdate).toHaveBeenCalledWith({
      docId: "doc-1",
      branchId: "branch-1",
      plate: [{ type: "p", children: [{ text: "Edited branch content" }] }],
      kind: "HUMAN",
      authorId: "admin-1",
      summary: "manual fix from v4",
    });
    expect(body).toEqual({
      data: {
        branchId: "branch-1",
        instructionContent: [
          { type: "p", children: [{ text: "Canonical branch content" }] },
        ],
        updateId: "update-1",
      },
    });
  });

  it("returns 422 when the submitted tree is invalid", async () => {
    const { appendPlateUpdate } = await getDocServiceMocks();

    const response = await PATCH(
      makeRequest({
        instructionContent: [{ type: "mystery", children: [{ text: "x" }] }],
      }),
      {
        params: Promise.resolve({ docId: "doc-1", branchId: "branch-1" }),
      },
    );

    expect(response.status).toBe(422);
    expect(appendPlateUpdate).not.toHaveBeenCalled();
  });
});
