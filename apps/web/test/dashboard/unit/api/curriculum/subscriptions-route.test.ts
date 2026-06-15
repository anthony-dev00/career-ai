import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/utils/auth", () => ({
  getUser: vi.fn(),
}));

vi.mock("@/lib/curriculum/helpers", () => ({
  validateClassAccess: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    curriculumTemplate: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
    curriculumLesson: {
      findMany: vi.fn(),
    },
    orgCurriculumSubscription: {
      upsert: vi.fn(),
      findUnique: vi.fn(),
      delete: vi.fn(),
    },
  },
}));

vi.mock("@/lib/curriculum/audit", () => ({
  CurriculumAuditAction: {
    TEMPLATE_SUBSCRIBED: "TEMPLATE_SUBSCRIBED",
    TEMPLATE_UNSUBSCRIBED: "TEMPLATE_UNSUBSCRIBED",
  },
  logCurriculumAudit: vi.fn(),
}));

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((error: unknown) => {
    const message = error instanceof Error ? error.message : "Error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }),
}));

import {
  GET,
  POST,
  DELETE,
} from "@/app/api/curriculum/manage/subscriptions/route";

const BASE_URL = "http://localhost/api/curriculum/manage/subscriptions";

function makeGetRequest(): NextRequest {
  return new NextRequest(BASE_URL, { method: "GET" });
}

function makePostRequest(body: unknown): NextRequest {
  return new NextRequest(BASE_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function makeDeleteRequest(body: unknown): NextRequest {
  return new NextRequest(BASE_URL, {
    method: "DELETE",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function getAuthMock() {
  const mod = await import("@/utils/auth");
  return mod.getUser as ReturnType<typeof vi.fn>;
}

async function getValidateClassAccessMock() {
  const mod = await import("@/lib/curriculum/helpers");
  return mod.validateClassAccess as ReturnType<typeof vi.fn>;
}

async function getPrismaMock() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    curriculumTemplate: {
      findMany: ReturnType<typeof vi.fn>;
      findFirst: ReturnType<typeof vi.fn>;
    };
    curriculumLesson: { findMany: ReturnType<typeof vi.fn> };
    orgCurriculumSubscription: {
      upsert: ReturnType<typeof vi.fn>;
      findUnique: ReturnType<typeof vi.fn>;
      delete: ReturnType<typeof vi.fn>;
    };
  };
}

const TEMPLATE = {
  id: "tmpl-1",
  name: "Career Readiness",
  description: "6-week course",
  modelType: "SIX_WEEK",
  totalWeeks: 6,
  orgSubscriptions: [],
  classCurricula: [],
};

describe("GET /api/curriculum/manage/subscriptions", () => {
  beforeEach(async () => {
    vi.resetAllMocks();

    const getUser = await getAuthMock();
    getUser.mockResolvedValue({
      userId: "admin-1",
      session: { user: { organizationId: "org-1" } },
    });

    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({ authorized: true, role: "ORG_ADMIN" });

    const prisma = await getPrismaMock();
    prisma.curriculumTemplate.findMany.mockResolvedValue([TEMPLATE]);
    prisma.curriculumLesson.findMany.mockResolvedValue([]);
  });

  it("returns 401 when unauthorized", async () => {
    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({
      authorized: false,
      response: new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      }),
    });

    const response = await GET();

    expect(response.status).toBe(401);
  });

  it("allows TEACHER role to read subscriptions", async () => {
    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({ authorized: true, role: "TEACHER" });

    const response = await GET();

    expect(response.status).toBe(200);
  });

  it("returns list of templates with subscription status", async () => {
    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toHaveLength(1);
    expect(body.data[0]).toMatchObject({
      templateId: "tmpl-1",
      templateName: "Career Readiness",
      isSubscribed: false,
    });
  });

  it("marks templates as subscribed when org has a subscription", async () => {
    const prisma = await getPrismaMock();
    prisma.curriculumTemplate.findMany.mockResolvedValue([
      {
        ...TEMPLATE,
        orgSubscriptions: [{ subscribedAt: new Date("2024-01-01") }],
        classCurricula: [{ id: "cc-1" }],
      },
    ]);

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data[0].isSubscribed).toBe(true);
    expect(body.data[0].classCount).toBe(1);
  });
});

describe("POST /api/curriculum/manage/subscriptions", () => {
  beforeEach(async () => {
    vi.resetAllMocks();

    const getUser = await getAuthMock();
    getUser.mockResolvedValue({
      userId: "admin-1",
      session: { user: { organizationId: "org-1" } },
    });

    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({ authorized: true, role: "ORG_ADMIN" });

    const prisma = await getPrismaMock();
    prisma.curriculumTemplate.findFirst.mockResolvedValue({
      id: "tmpl-1",
      name: "Career Readiness",
    });
    prisma.orgCurriculumSubscription.upsert.mockResolvedValue({
      id: "sub-1",
      templateId: "tmpl-1",
      subscribedAt: new Date("2024-01-01"),
    });
  });

  it("returns 401 when unauthorized", async () => {
    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({
      authorized: false,
      response: new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      }),
    });

    const response = await POST(makePostRequest({ templateId: "tmpl-1" }));

    expect(response.status).toBe(401);
  });

  it("returns 403 when TEACHER tries to subscribe", async () => {
    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({
      authorized: false,
      response: new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { "content-type": "application/json" },
      }),
    });

    const response = await POST(makePostRequest({ templateId: "tmpl-1" }));

    expect(response.status).toBe(403);
  });

  it("returns 400 for invalid payload", async () => {
    const response = await POST(makePostRequest({ templateId: "" }));

    expect(response.status).toBe(400);
  });

  it("returns 404 when template is not found or unpublished", async () => {
    const prisma = await getPrismaMock();
    prisma.curriculumTemplate.findFirst.mockResolvedValue(null);

    const response = await POST(makePostRequest({ templateId: "tmpl-missing" }));

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Template not found" });
  });

  it("subscribes and returns the subscription data", async () => {
    const response = await POST(makePostRequest({ templateId: "tmpl-1" }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toMatchObject({
      templateId: "tmpl-1",
      subscribedAt: expect.any(String),
    });
  });
});

describe("DELETE /api/curriculum/manage/subscriptions", () => {
  beforeEach(async () => {
    vi.resetAllMocks();

    const getUser = await getAuthMock();
    getUser.mockResolvedValue({
      userId: "admin-1",
      session: { user: { organizationId: "org-1" } },
    });

    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({ authorized: true, role: "ORG_ADMIN" });

    const prisma = await getPrismaMock();
    prisma.orgCurriculumSubscription.findUnique.mockResolvedValue({ id: "sub-1" });
    prisma.orgCurriculumSubscription.delete.mockResolvedValue({ id: "sub-1" });
  });

  it("returns 401 when unauthorized", async () => {
    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({
      authorized: false,
      response: new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { "content-type": "application/json" },
      }),
    });

    const response = await DELETE(makeDeleteRequest({ templateId: "tmpl-1" }));

    expect(response.status).toBe(401);
  });

  it("returns 403 when TEACHER tries to unsubscribe", async () => {
    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({
      authorized: false,
      response: new Response(JSON.stringify({ error: "Forbidden" }), {
        status: 403,
        headers: { "content-type": "application/json" },
      }),
    });

    const response = await DELETE(makeDeleteRequest({ templateId: "tmpl-1" }));

    expect(response.status).toBe(403);
  });

  it("returns 400 for invalid payload", async () => {
    const response = await DELETE(makeDeleteRequest({ templateId: "" }));

    expect(response.status).toBe(400);
  });

  it("returns 404 when subscription does not exist", async () => {
    const prisma = await getPrismaMock();
    prisma.orgCurriculumSubscription.findUnique.mockResolvedValue(null);

    const response = await DELETE(makeDeleteRequest({ templateId: "tmpl-1" }));

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Subscription not found" });
  });

  it("deletes the subscription and returns success without requiring an action field", async () => {
    // action field is no longer required in the API contract
    const response = await DELETE(makeDeleteRequest({ templateId: "tmpl-1" }));
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toEqual({ success: true });
  });
});
