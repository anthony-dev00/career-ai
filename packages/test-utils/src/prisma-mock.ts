import { vi } from "vitest";

function createModelMock() {
  return {
    findUnique: vi.fn(),
    findFirst: vi.fn(),
    findMany: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    delete: vi.fn(),
    deleteMany: vi.fn(),
    upsert: vi.fn(),
    count: vi.fn(),
    createMany: vi.fn(),
  };
}

/**
 * Creates a mock PrismaClient with `vi.fn()` stubs for every SSO-related
 * model and common top-level methods ($transaction, $queryRaw).
 */
export function createMockPrisma() {
  return {
    user: createModelMock(),
    organization: createModelMock(),
    organizationMember: createModelMock(),
    ssoConfig: createModelMock(),
    ssoDomain: createModelMock(),
    ssoCertificate: createModelMock(),
    ssoIdentity: createModelMock(),
    ssoRoleMapping: createModelMock(),
    refreshToken: createModelMock(),
    tokenRevocation: createModelMock(),
    userInvite: createModelMock(),
    scimConfig: createModelMock(),
    // Phase 2 audit-log rework (2026-04-27): SsoAuditLog was split into
    // OrganizationAuditLog (org-internal events) + AdminAuditLog
    // (Thorne-staff actions). Both are mocked here for unit tests that
    // bypass real Prisma.
    organizationAuditLog: createModelMock(),
    adminAuditLog: createModelMock(),
    scimGroup: createModelMock(),
    scimGroupMember: createModelMock(),
    $transaction: vi.fn(),
    $queryRaw: vi.fn(),
    $executeRaw: vi.fn(),
    $executeRawUnsafe: vi.fn(),
  };
}

export type MockPrisma = ReturnType<typeof createMockPrisma>;

/**
 * Convenience helper to wire up $transaction so it invokes the callback with
 * a mock transaction client containing the provided model stubs.
 *
 * @example
 *   setupTransactionMock(mockPrisma, {
 *     user: { create: vi.fn().mockResolvedValue(mockUser) },
 *     userInvite: { findFirst: vi.fn().mockResolvedValue(invite) },
 *   });
 */
export function setupTransactionMock(
  mock: MockPrisma,
  txModels: Record<string, Record<string, ReturnType<typeof vi.fn>>>,
): void {
  mock.$transaction.mockImplementation(async (callback: unknown) =>
    (callback as (tx: typeof txModels) => Promise<unknown>)(txModels),
  );
}
