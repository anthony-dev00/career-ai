import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockGetServerSession = vi.hoisted(() => vi.fn());
const mockCVBuilderDraft = vi.hoisted(() => ({
  count: vi.fn(),
  findMany: vi.fn(),
  findFirst: vi.fn(),
  findUnique: vi.fn(),
  create: vi.fn(),
  update: vi.fn(),
  delete: vi.fn(),
}));

vi.mock("@/lib/auth/server", () => ({
  getServerSession: mockGetServerSession,
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    cVBuilderDraft: mockCVBuilderDraft,
  },
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((error: unknown) => {
    const message = error instanceof Error ? error.message : "Error";
    return Response.json({ error: message }, { status: 500 });
  }),
}));

import {
  GET as listDrafts,
  POST as upsertDraft,
} from "@/app/api/cv-builder/drafts/route";
import {
  GET as getDraft,
  DELETE as deleteDraft,
} from "@/app/api/cv-builder/drafts/[sessionId]/route";

function authAs(userId: string | null) {
  mockGetServerSession.mockResolvedValue(
    userId ? { user: { id: userId, email: `${userId}@test.example` } } : null,
  );
}

function jsonRequest(url: string, body: unknown) {
  return new NextRequest(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function draft(overrides: Record<string, unknown> = {}) {
  return {
    id: "draft-1",
    userId: "user-1",
    sessionId: "session-1",
    templateId: "modern",
    title: "Backend Resume",
    doc: { contact_information: { full_name: "Ada" } },
    sectionCompletion: { summary: 100 },
    createdAt: new Date("2026-05-08T10:00:00.000Z"),
    updatedAt: new Date("2026-05-09T10:00:00.000Z"),
    ...overrides,
  };
}

describe("CV builder draft API", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authAs("user-1");
  });

  it("requires authentication for draft listing", async () => {
    authAs(null);

    const response = await listDrafts();

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: "Unauthorized" });
  });

  it("lists only current-user drafts ordered by latest update", async () => {
    mockCVBuilderDraft.findMany.mockResolvedValue([draft()]);

    const response = await listDrafts();

    expect(response.status).toBe(200);
    expect(mockCVBuilderDraft.findMany).toHaveBeenCalledWith({
      where: { userId: "user-1" },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        sessionId: true,
        templateId: true,
        title: true,
        sectionCompletion: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    expect(await response.json()).toMatchObject({
      data: [
        {
          id: "draft-1",
          sessionId: "session-1",
          templateId: "modern",
          title: "Backend Resume",
          sectionCompletion: { summary: 100 },
          createdAt: "2026-05-08T10:00:00.000Z",
          updatedAt: "2026-05-09T10:00:00.000Z",
        },
      ],
    });
  });

  it("creates a new draft when the request includes a document", async () => {
    const doc = { contact_information: { full_name: "Ada" } };
    mockCVBuilderDraft.findUnique.mockResolvedValue(null);
    mockCVBuilderDraft.create.mockResolvedValue(draft({ doc }));

    const response = await upsertDraft(
      jsonRequest("http://localhost/api/cv-builder/drafts", {
        sessionId: "session-1",
        templateId: "modern",
        title: "Backend Resume",
        doc,
        sectionCompletion: { summary: 100 },
      }),
    );

    expect(response.status).toBe(201);
    expect(mockCVBuilderDraft.create).toHaveBeenCalledWith({
      data: {
        userId: "user-1",
        sessionId: "session-1",
        templateId: "modern",
        title: "Backend Resume",
        doc,
        sectionCompletion: { summary: 100 },
      },
    });
    expect(await response.json()).toMatchObject({
      data: { sessionId: "session-1", doc },
    });
  });

  it("rejects oversize draft payloads with 413 before parsing", async () => {
    // Build a payload over the 1 MB ceiling. Use a string so JSON.parse never
    // runs against it: the route should bail out on the raw-body length check.
    const oversizeDoc = "x".repeat(1_100_000);
    const request = new NextRequest("http://localhost/api/cv-builder/drafts", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sessionId: "session-oversize",
        templateId: "modern",
        doc: { content: oversizeDoc },
      }),
    });

    const response = await upsertDraft(request);

    expect(response.status).toBe(413);
    expect(mockCVBuilderDraft.findUnique).not.toHaveBeenCalled();
    expect(mockCVBuilderDraft.create).not.toHaveBeenCalled();
    expect(mockCVBuilderDraft.update).not.toHaveBeenCalled();
  });

  it("rejects metadata-only create requests", async () => {
    mockCVBuilderDraft.findUnique.mockResolvedValue(null);

    const response = await upsertDraft(
      jsonRequest("http://localhost/api/cv-builder/drafts", {
        sessionId: "session-1",
        templateId: "modern",
      }),
    );

    expect(response.status).toBe(400);
    expect(mockCVBuilderDraft.create).not.toHaveBeenCalled();
  });

  it("updates an existing draft with partial metadata", async () => {
    mockCVBuilderDraft.findUnique.mockResolvedValue({
      id: "draft-1",
      templateId: "classic",
    });
    mockCVBuilderDraft.update.mockResolvedValue(
      draft({ templateId: "modern", sectionCompletion: { skills: 75 } }),
    );

    const response = await upsertDraft(
      jsonRequest("http://localhost/api/cv-builder/drafts", {
        sessionId: "session-1",
        templateId: "modern",
        sectionCompletion: { skills: 75 },
      }),
    );

    expect(response.status).toBe(200);
    expect(mockCVBuilderDraft.update).toHaveBeenCalledWith({
      where: { id: "draft-1" },
      data: {
        templateId: "modern",
        sectionCompletion: { skills: 75 },
      },
    });
  });

  it("loads and deletes drafts through the session-scoped route", async () => {
    mockCVBuilderDraft.findUnique
      .mockResolvedValueOnce(draft())
      .mockResolvedValueOnce({ id: "draft-1" });
    mockCVBuilderDraft.delete.mockResolvedValue(draft());

    const getResponse = await getDraft(new NextRequest("http://localhost"), {
      params: Promise.resolve({ sessionId: "session-1" }),
    });
    const deleteResponse = await deleteDraft(new NextRequest("http://localhost"), {
      params: Promise.resolve({ sessionId: "session-1" }),
    });

    expect(getResponse.status).toBe(200);
    expect(await getResponse.json()).toMatchObject({
      data: { sessionId: "session-1", doc: { contact_information: { full_name: "Ada" } } },
    });
    expect(deleteResponse.status).toBe(200);
    expect(mockCVBuilderDraft.delete).toHaveBeenCalledWith({
      where: { id: "draft-1" },
    });
  });
});
