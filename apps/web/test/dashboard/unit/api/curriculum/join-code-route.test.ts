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
    class: { findUnique: vi.fn() },
    classInviteCode: {
      findFirst: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
    },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/curriculum/audit", () => ({
  CurriculumAuditAction: {
    JOIN_CODE_GENERATED: "JOIN_CODE_GENERATED",
    JOIN_CODE_DISABLED: "JOIN_CODE_DISABLED",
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
} from "@/app/api/curriculum/classes/[classId]/join-code/route";

const BASE_URL = "http://localhost/api/curriculum/classes/class-1/join-code";
const DEFAULT_PARAMS = Promise.resolve({ classId: "class-1" });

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
    class: { findUnique: ReturnType<typeof vi.fn> };
    classInviteCode: {
      findFirst: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
      create: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
}

const ACTIVE_CODE_RECORD = {
  code: "ABC123",
  isActive: true,
  expiresAt: null,
  maxUses: null,
  usedCount: 0,
  createdAt: new Date("2024-01-01T00:00:00.000Z"),
};

const ACTIVE_CLASS = {
  organizationId: "org-1",
  teacherId: "teacher-1",
  isActive: true,
};

function makeRequest(method = "GET"): NextRequest {
  return new NextRequest(BASE_URL, { method });
}

describe("GET /api/curriculum/classes/[classId]/join-code", () => {
  beforeEach(async () => {
    vi.resetAllMocks();

    const getUser = await getAuthMock();
    getUser.mockResolvedValue({
      userId: "teacher-1",
      session: { user: { organizationId: "org-1" } },
    });

    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({ authorized: true, role: "TEACHER" });

    const prisma = await getPrismaMock();
    prisma.class.findUnique.mockResolvedValue(ACTIVE_CLASS);
    prisma.classInviteCode.findFirst.mockResolvedValue(ACTIVE_CODE_RECORD);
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

    const response = await GET(makeRequest(), { params: DEFAULT_PARAMS });

    expect(response.status).toBe(401);
  });

  it("returns 404 when class not found", async () => {
    const prisma = await getPrismaMock();
    prisma.class.findUnique.mockResolvedValue(null);

    const response = await GET(makeRequest(), { params: DEFAULT_PARAMS });

    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "Not found" });
  });

  it("returns 403 when teacher does not own the class", async () => {
    const prisma = await getPrismaMock();
    prisma.class.findUnique.mockResolvedValue({
      organizationId: "org-1",
      teacherId: "other-teacher",
      isActive: true,
    });

    const response = await GET(makeRequest(), { params: DEFAULT_PARAMS });

    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "Forbidden" });
  });

  it("allows ORG_ADMIN to access another teacher's join code", async () => {
    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({ authorized: true, role: "ORG_ADMIN" });

    const prisma = await getPrismaMock();
    prisma.class.findUnique.mockResolvedValue({
      organizationId: "org-1",
      teacherId: "other-teacher",
      isActive: true,
    });

    const response = await GET(makeRequest(), { params: DEFAULT_PARAMS });

    expect(response.status).toBe(200);
  });

  it("returns null data when no active code exists", async () => {
    const prisma = await getPrismaMock();
    prisma.classInviteCode.findFirst.mockResolvedValue(null);

    const response = await GET(makeRequest(), { params: DEFAULT_PARAMS });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: null });
  });

  it("returns the active join code", async () => {
    const response = await GET(makeRequest(), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toMatchObject({
      code: "ABC123",
      isActive: true,
      expiresAt: null,
      maxUses: null,
      usedCount: 0,
    });
  });
});

describe("POST /api/curriculum/classes/[classId]/join-code", () => {
  beforeEach(async () => {
    vi.resetAllMocks();

    const getUser = await getAuthMock();
    getUser.mockResolvedValue({
      userId: "teacher-1",
      session: { user: { organizationId: "org-1" } },
    });

    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({ authorized: true, role: "TEACHER" });

    const prisma = await getPrismaMock();
    prisma.class.findUnique.mockResolvedValue(ACTIVE_CLASS);
    prisma.$transaction.mockImplementation(
      async (fn: (tx: unknown) => Promise<unknown>) => fn({
        classInviteCode: {
          updateMany: vi.fn().mockResolvedValue({ count: 1 }),
          create: vi.fn().mockResolvedValue(ACTIVE_CODE_RECORD),
        },
        curriculumAuditLog: { create: vi.fn() },
      }),
    );
    // Make classInviteCode.findFirst return null so code uniqueness check passes
    prisma.classInviteCode.findFirst.mockResolvedValue(null);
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

    const response = await POST(makeRequest("POST"), { params: DEFAULT_PARAMS });

    expect(response.status).toBe(401);
  });

  it("returns 403 when teacher does not own the class", async () => {
    const prisma = await getPrismaMock();
    prisma.class.findUnique.mockResolvedValue({
      organizationId: "org-1",
      teacherId: "other-teacher",
      isActive: true,
    });

    const response = await POST(makeRequest("POST"), { params: DEFAULT_PARAMS });

    expect(response.status).toBe(403);
  });

  it("generates and returns a new join code for the class teacher", async () => {
    const response = await POST(makeRequest("POST"), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(201);
    expect(body.data).toMatchObject({ code: "ABC123", isActive: true });
  });

  it("allows ORG_ADMIN to generate a join code", async () => {
    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({ authorized: true, role: "ORG_ADMIN" });

    const prisma = await getPrismaMock();
    prisma.class.findUnique.mockResolvedValue({
      organizationId: "org-1",
      teacherId: "other-teacher",
      isActive: true,
    });

    const response = await POST(makeRequest("POST"), { params: DEFAULT_PARAMS });

    expect(response.status).toBe(201);
  });
});

describe("DELETE /api/curriculum/classes/[classId]/join-code", () => {
  beforeEach(async () => {
    vi.resetAllMocks();

    const getUser = await getAuthMock();
    getUser.mockResolvedValue({
      userId: "teacher-1",
      session: { user: { organizationId: "org-1" } },
    });

    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({ authorized: true, role: "TEACHER" });

    const prisma = await getPrismaMock();
    prisma.class.findUnique.mockResolvedValue(ACTIVE_CLASS);
    prisma.$transaction.mockImplementation(
      async (fn: (tx: unknown) => Promise<unknown>) => fn({
        classInviteCode: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
        curriculumAuditLog: { create: vi.fn() },
      }),
    );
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

    const response = await DELETE(makeRequest("DELETE"), { params: DEFAULT_PARAMS });

    expect(response.status).toBe(401);
  });

  it("returns 403 when teacher does not own the class", async () => {
    const prisma = await getPrismaMock();
    prisma.class.findUnique.mockResolvedValue({
      organizationId: "org-1",
      teacherId: "other-teacher",
      isActive: true,
    });

    const response = await DELETE(makeRequest("DELETE"), { params: DEFAULT_PARAMS });

    expect(response.status).toBe(403);
  });

  it("disables the active join code and returns success", async () => {
    const response = await DELETE(makeRequest("DELETE"), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.data).toEqual({ disabled: true });
  });

  it("allows ORG_ADMIN to disable another teacher's join code", async () => {
    const validateClassAccess = await getValidateClassAccessMock();
    validateClassAccess.mockResolvedValue({ authorized: true, role: "ORG_ADMIN" });

    const prisma = await getPrismaMock();
    prisma.class.findUnique.mockResolvedValue({
      organizationId: "org-1",
      teacherId: "other-teacher",
      isActive: true,
    });

    const response = await DELETE(makeRequest("DELETE"), { params: DEFAULT_PARAMS });

    expect(response.status).toBe(200);
  });
});
