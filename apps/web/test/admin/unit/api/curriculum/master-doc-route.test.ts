import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/admin/rbac/require-permission", () => ({
  requireAdminPermission: vi.fn(),
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    curriculumDoc: { findUnique: vi.fn() },
  };
  return { prisma };
});

vi.mock("@thorneai/db", () => ({
  appendPlateUpdate: vi.fn(),
  materializeDoc: vi.fn(),
}));

// PATCH itself catches into apiErrorResponse; keep its shape simple so
// we can assert on `status` without depending on the real implementation.
vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: (err: unknown) => {
    const msg = err instanceof Error ? err.message : "unknown";
    return new Response(JSON.stringify({ error: msg }), { status: 500 });
  },
}));

const { PATCH } = await import(
  "@/app/api/admin/curriculum/docs/[docId]/route"
);

const DOC_ID = "ckxyz1234567890abcdefghij"; // 25-char lowercase cuid shape

async function getMocks() {
  const rbac = await import("@/lib/admin/rbac/require-permission");
  const prismaMod = await import("@/lib/prisma");
  const dbMod = await import("@thorneai/db");
  return {
    requireAdminPermission: rbac.requireAdminPermission as ReturnType<
      typeof vi.fn
    >,
    prisma: prismaMod.prisma as unknown as {
      curriculumDoc: { findUnique: ReturnType<typeof vi.fn> };
    },
    appendPlateUpdate: dbMod.appendPlateUpdate as ReturnType<typeof vi.fn>,
    materializeDoc: dbMod.materializeDoc as ReturnType<typeof vi.fn>,
  };
}

function makeRequest(body: unknown) {
  return new Request(`http://localhost/api/admin/curriculum/docs/${DOC_ID}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

const validPlate = [{ type: "p", children: [{ text: "hi" }] }];

describe("PATCH /api/admin/curriculum/docs/[docId]", () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    const m = await getMocks();
    m.requireAdminPermission.mockResolvedValue({ adminId: "admin-1" });
    m.prisma.curriculumDoc.findUnique.mockResolvedValue({
      id: DOC_ID,
      scope: "MASTER",
      parentDocId: null,
    });
    m.appendPlateUpdate.mockResolvedValue({
      updateId: "update-1",
      noop: false,
    });
    m.materializeDoc.mockResolvedValue(validPlate);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("happy path: writes update + returns canonical plate", async () => {
    const m = await getMocks();
    const res = await PATCH(makeRequest({ instructionContent: validPlate }), {
      params: Promise.resolve({ docId: DOC_ID }),
    });
    const body = await res.json();
    expect(res.status).toBe(200);
    expect(m.appendPlateUpdate).toHaveBeenCalledWith({
      docId: DOC_ID,
      plate: validPlate,
      kind: "HUMAN",
      authorId: "admin-1",
      summary: "manual edit on MASTER",
    });
    expect(body.data).toMatchObject({
      docId: DOC_ID,
      instructionContent: validPlate,
      updateId: "update-1",
    });
  });

  it("404s without hitting Prisma when docId is not a cuid shape", async () => {
    const m = await getMocks();
    const req = new Request("http://localhost/api/admin/curriculum/docs/x", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ instructionContent: validPlate }),
    });
    const res = await PATCH(req, {
      params: Promise.resolve({ docId: "x" }),
    });
    expect(res.status).toBe(404);
    expect(m.prisma.curriculumDoc.findUnique).not.toHaveBeenCalled();
  });

  it("404s when the doc doesn't exist", async () => {
    const m = await getMocks();
    m.prisma.curriculumDoc.findUnique.mockResolvedValueOnce(null);
    const res = await PATCH(makeRequest({ instructionContent: validPlate }), {
      params: Promise.resolve({ docId: DOC_ID }),
    });
    expect(res.status).toBe(404);
    expect(m.appendPlateUpdate).not.toHaveBeenCalled();
  });

  it("409s when called on a non-MASTER doc (org overlay or class fork)", async () => {
    const m = await getMocks();
    m.prisma.curriculumDoc.findUnique.mockResolvedValueOnce({
      id: DOC_ID,
      scope: "ORG",
      parentDocId: null,
    });
    const res = await PATCH(makeRequest({ instructionContent: validPlate }), {
      params: Promise.resolve({ docId: DOC_ID }),
    });
    const body = await res.json();
    expect(res.status).toBe(409);
    expect(body.error).toBe("wrong_endpoint");
    expect(m.appendPlateUpdate).not.toHaveBeenCalled();
  });

  it("409s when called on a branched master doc (parentDocId set)", async () => {
    const m = await getMocks();
    m.prisma.curriculumDoc.findUnique.mockResolvedValueOnce({
      id: DOC_ID,
      scope: "MASTER",
      parentDocId: "parent-doc-1",
    });
    const res = await PATCH(makeRequest({ instructionContent: validPlate }), {
      params: Promise.resolve({ docId: DOC_ID }),
    });
    expect(res.status).toBe(409);
    expect(m.appendPlateUpdate).not.toHaveBeenCalled();
  });

  it("400s on malformed JSON body", async () => {
    const res = await PATCH(makeRequest("{not json"), {
      params: Promise.resolve({ docId: DOC_ID }),
    });
    expect(res.status).toBe(400);
  });

  it("400s when required body shape is missing", async () => {
    const res = await PATCH(makeRequest({ wrong: "shape" }), {
      params: Promise.resolve({ docId: DOC_ID }),
    });
    expect(res.status).toBe(400);
  });

  it("422s on an invalid Plate tree", async () => {
    const m = await getMocks();
    const res = await PATCH(
      makeRequest({
        instructionContent: [{ type: "mystery-block", children: [{ text: "x" }] }],
      }),
      { params: Promise.resolve({ docId: DOC_ID }) },
    );
    expect(res.status).toBe(422);
    expect(m.appendPlateUpdate).not.toHaveBeenCalled();
  });
});
