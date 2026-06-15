import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin/rbac/require-permission", () => ({
  requireAdminPermission: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    curriculumDoc: {
      findUnique: vi.fn(),
    },
    curriculumDocVersion: {
      findUnique: vi.fn(),
    },
  };

  return { prisma };
});

vi.mock("@thorneai/db", () => ({
  createBranch: vi.fn(),
}));

vi.mock("@/lib/logger", () => ({
  logger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
  },
}));

const { POST } = await import(
  "@/app/api/admin/curriculum/docs/[docId]/branches/route"
);

async function getRequireAdminMock() {
  const mod = await import("@/lib/admin/rbac/require-permission");
  return mod.requireAdminPermission as ReturnType<typeof vi.fn>;
}

async function getPrismaMock() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    curriculumDoc: {
      findUnique: ReturnType<typeof vi.fn>;
    };
    curriculumDocVersion: {
      findUnique: ReturnType<typeof vi.fn>;
    };
  };
}

async function getDocServiceMocks() {
  const mod = await import("@thorneai/db");
  return {
    createBranch: mod.createBranch as ReturnType<typeof vi.fn>,
  };
}

function makeRequest(body: Record<string, unknown>) {
  return new Request("http://localhost/api/admin/curriculum/docs/doc-1/branches", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/admin/curriculum/docs/[docId]/branches", () => {
  beforeEach(async () => {
    vi.resetAllMocks();

    const requireAdminPermission = await getRequireAdminMock();
    requireAdminPermission.mockResolvedValue({ adminId: "admin-1" });

    const prisma = await getPrismaMock();
    prisma.curriculumDoc.findUnique.mockResolvedValue({ id: "doc-1" });
    prisma.curriculumDocVersion.findUnique.mockResolvedValue({
      id: "version-1",
      docId: "doc-1",
      name: "v4",
      branchId: null,
    });

    const { createBranch } = await getDocServiceMocks();
    createBranch.mockResolvedValue({
      id: "branch-1",
      name: "v4-edit-20260420-120000",
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("creates a version-edit branch from the selected version", async () => {
    const { createBranch } = await getDocServiceMocks();

    const response = await POST(makeRequest({ versionId: "version-1" }), {
      params: Promise.resolve({ docId: "doc-1" }),
    });
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(createBranch).toHaveBeenCalledWith(
      expect.objectContaining({
        docId: "doc-1",
        forkedAtVersion: "version-1",
      }),
    );
    expect(body).toEqual({
      data: {
        branchId: "branch-1",
        branchName: "v4-edit-20260420-120000",
        editorPath: "/admin/curriculum/docs/doc-1/branches/branch-1",
      },
    });
  });

  it("returns 404 when the selected version belongs to a different doc", async () => {
    const prisma = await getPrismaMock();
    prisma.curriculumDocVersion.findUnique.mockResolvedValue({
      id: "version-1",
      docId: "other-doc",
      name: "v4",
      branchId: null,
    });

    const response = await POST(makeRequest({ versionId: "version-1" }), {
      params: Promise.resolve({ docId: "doc-1" }),
    });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "version_not_found" });
  });
});
