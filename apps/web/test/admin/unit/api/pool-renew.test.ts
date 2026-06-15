import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// ---------------------------------------------------------------------------
// Mocks — must be hoisted before handler import
// ---------------------------------------------------------------------------

vi.mock("@/lib/audit/log", () => ({
  emitAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
  emitAdminAuditEvent: vi.fn(async () => ({ correlationId: "test-correlation" })),
}));

vi.mock("@/lib/admin/rbac", () => ({
  requireAdminPermission: vi.fn(),
  PERMISSIONS: { POOL_CREATE: "pool.create" },
}));

vi.mock("@/lib/prisma", () => {
  const prisma = {
    creditPool: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    organization: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
    adminAuditLog: {
      create: vi.fn(),
    },
    usageAlert: {
      updateMany: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  return { prisma };
});

vi.mock("@/lib/server/api-errors", () => ({
  apiErrorResponse: vi.fn((err: unknown) => {
    const message = err instanceof Error ? err.message : "Error";
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }),
}));

// ---------------------------------------------------------------------------
// Handler import — after mocks
// ---------------------------------------------------------------------------

import { POST } from "@/app/api/admin/organizations/[id]/pool/renew/route";

// ---------------------------------------------------------------------------
// Typed accessors
// ---------------------------------------------------------------------------

async function getMockedAuth() {
  const mod = await import("@/lib/admin/rbac");
  return mod.requireAdminPermission as ReturnType<typeof vi.fn>;
}

async function getMockedPrisma() {
  const mod = await import("@/lib/prisma");
  return mod.prisma as unknown as {
    creditPool: {
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    organization: {
      findUnique: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
    adminAuditLog: {
      create: ReturnType<typeof vi.fn>;
    };
    usageAlert: {
      updateMany: ReturnType<typeof vi.fn>;
    };
    $transaction: ReturnType<typeof vi.fn>;
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const BASE_URL = "http://localhost/api/admin/organizations/org-1/pool/renew";
const DEFAULT_PARAMS = Promise.resolve({ id: "org-1" });
const DEFAULT_CONTEXT = { adminId: "admin-123", role: "OWNER", assignedOrganizationIds: [] };

const VALID_BODY = {
  creditsTotal: 10000,
  tokenStartDate: "2026-04-01T00:00:00Z",
  tokenEndDate: "2027-04-01T00:00:00Z",
};

const MOCK_POOL = {
  id: "pool-1",
  creditsTotal: 5000,
  creditsUsed: 1000,
  bonusCredits: 0,
  overdraftPolicy: "SOFT",
};

const MOCK_ORG = {
  tokenStartDate: new Date("2026-01-01"),
  tokenEndDate: new Date("2026-06-30"),
};

const UPDATED_POOL = {
  id: "pool-1",
  creditsTotal: 10000,
  creditsUsed: 0,
  bonusCredits: 0,
};

function makePostRequest(body: unknown): Request {
  return new Request(BASE_URL, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

// ---------------------------------------------------------------------------
// POST /admin/organizations/[id]/pool/renew
// ---------------------------------------------------------------------------

describe("POST /admin/organizations/[id]/pool/renew", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    const requireAdminPermission = await getMockedAuth();
    requireAdminPermission.mockResolvedValue(DEFAULT_CONTEXT);
    const prisma = await getMockedPrisma();
    prisma.creditPool.findUnique.mockResolvedValue(MOCK_POOL);
    prisma.organization.findUnique.mockResolvedValue(MOCK_ORG);
    // $transaction now returns an array: [updatedPool, updatedOrg, updateManyResult].
    // The audit emit moved out-of-tx after the Phase 4 retrofit.
    prisma.$transaction.mockImplementation(async () => {
      return [UPDATED_POOL, {}, { count: 2 }];
    });
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  // -------------------------------------------------------------------------
  // Happy path
  // -------------------------------------------------------------------------

  it("returns { pool, message } with status 200 on valid payload", async () => {
    const response = await POST(makePostRequest(VALID_BODY), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(body.pool).toBeDefined();
    expect(body.message).toBe("Contract renewed successfully.");
  });

  it("returns the updated pool from the transaction result", async () => {
    const response = await POST(makePostRequest(VALID_BODY), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(body.pool.id).toBe("pool-1");
    expect(body.pool.creditsUsed).toBe(0);
    expect(body.pool.creditsTotal).toBe(10000);
  });

  // -------------------------------------------------------------------------
  // Validation — invalid payloads
  // -------------------------------------------------------------------------

  it("returns 400 when creditsTotal is negative", async () => {
    const response = await POST(
      makePostRequest({ ...VALID_BODY, creditsTotal: -1 }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Invalid payload");
  });

  it("returns 400 when creditsTotal is a float (non-integer)", async () => {
    const response = await POST(
      makePostRequest({ ...VALID_BODY, creditsTotal: 1000.5 }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Invalid payload");
  });

  it("returns 400 when tokenEndDate is missing", async () => {
    const { tokenEndDate: _removed, ...bodyWithoutEnd } = VALID_BODY;
    const response = await POST(
      makePostRequest(bodyWithoutEnd),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Invalid payload");
  });

  it("returns 400 when tokenEndDate is not a valid datetime string", async () => {
    const response = await POST(
      makePostRequest({ ...VALID_BODY, tokenEndDate: "not-a-date" }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Invalid payload");
  });

  it("returns 400 when creditsTotal is zero (must be positive)", async () => {
    const response = await POST(
      makePostRequest({ ...VALID_BODY, creditsTotal: 0 }),
      { params: DEFAULT_PARAMS },
    );
    const body = await response.json();

    expect(response.status).toBe(400);
    expect(body.error).toBe("Invalid payload");
  });

  // -------------------------------------------------------------------------
  // Pool not found
  // -------------------------------------------------------------------------

  it("returns 404 when no pool exists for the organization", async () => {
    const prisma = await getMockedPrisma();
    prisma.creditPool.findUnique.mockResolvedValue(null);

    const response = await POST(makePostRequest(VALID_BODY), { params: DEFAULT_PARAMS });
    const body = await response.json();

    expect(response.status).toBe(404);
    expect(body.error).toBe("Pool not found for this organization");
  });

  // -------------------------------------------------------------------------
  // Transaction shape
  // -------------------------------------------------------------------------

  it("calls $transaction exactly once", async () => {
    const prisma = await getMockedPrisma();

    await POST(makePostRequest(VALID_BODY), { params: DEFAULT_PARAMS });

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it("passes exactly 3 operations to $transaction (pool + org + alerts)", async () => {
    const prisma = await getMockedPrisma();

    await POST(makePostRequest(VALID_BODY), { params: DEFAULT_PARAMS });

    const transactionArg = prisma.$transaction.mock.calls[0][0];
    expect(Array.isArray(transactionArg)).toBe(true);
    expect(transactionArg).toHaveLength(3);
  });

  // -------------------------------------------------------------------------
  // Audit emit
  // -------------------------------------------------------------------------

  it("emits a CONTRACT_RENEWED audit event", async () => {
    const auditMod = await import("@/lib/audit/log");
    const emitAuditEvent = auditMod.emitAuditEvent as ReturnType<typeof vi.fn>;

    await POST(makePostRequest(VALID_BODY), { params: DEFAULT_PARAMS });

    expect(emitAuditEvent).toHaveBeenCalledWith(
      expect.objectContaining({ event: "CONTRACT_RENEWED" }),
    );
  });

  it("audit metadata includes the new contract values", async () => {
    const auditMod = await import("@/lib/audit/log");
    const emitAuditEvent = auditMod.emitAuditEvent as ReturnType<typeof vi.fn>;

    await POST(makePostRequest(VALID_BODY), { params: DEFAULT_PARAMS });

    const emitCall = emitAuditEvent.mock.calls[0]?.[0] as {
      metadata: { newContract: Record<string, unknown> };
    };
    expect(emitCall.metadata.newContract).toMatchObject({
      creditsTotal: 10000,
      tokenStartDate: "2026-04-01T00:00:00Z",
      tokenEndDate: "2027-04-01T00:00:00Z",
    });
  });

  it("audit metadata includes previous pool state for rollback context", async () => {
    const auditMod = await import("@/lib/audit/log");
    const emitAuditEvent = auditMod.emitAuditEvent as ReturnType<typeof vi.fn>;

    await POST(makePostRequest(VALID_BODY), { params: DEFAULT_PARAMS });

    const emitCall = emitAuditEvent.mock.calls[0]?.[0] as {
      metadata: { previousPool: Record<string, unknown> };
    };
    expect(emitCall.metadata.previousPool).toMatchObject({
      creditsTotal: MOCK_POOL.creditsTotal,
      creditsUsed: MOCK_POOL.creditsUsed,
      bonusCredits: MOCK_POOL.bonusCredits,
    });
  });

  // -------------------------------------------------------------------------
  // Alert resolution
  // -------------------------------------------------------------------------

  it("calls usageAlert.updateMany to resolve all ACTIVE alerts", async () => {
    const prisma = await getMockedPrisma();

    await POST(makePostRequest(VALID_BODY), { params: DEFAULT_PARAMS });

    expect(prisma.usageAlert.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          organizationId: "org-1",
          status: "ACTIVE",
        }),
        data: expect.objectContaining({ status: "RESOLVED" }),
      }),
    );
  });

  // -------------------------------------------------------------------------
  // Pool reset
  // -------------------------------------------------------------------------

  it("resets creditsUsed to 0 and bonusCredits to 0 in pool update", async () => {
    const prisma = await getMockedPrisma();

    await POST(makePostRequest(VALID_BODY), { params: DEFAULT_PARAMS });

    expect(prisma.creditPool.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          creditsUsed: 0,
          bonusCredits: 0,
          creditsTotal: 10000,
        }),
      }),
    );
  });

  it("updates pool by pool.id (not organizationId directly)", async () => {
    const prisma = await getMockedPrisma();

    await POST(makePostRequest(VALID_BODY), { params: DEFAULT_PARAMS });

    expect(prisma.creditPool.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: "pool-1" },
      }),
    );
  });
});
