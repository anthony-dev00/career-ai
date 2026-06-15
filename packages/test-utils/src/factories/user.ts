import type { User } from "@thorneai/db";
import { factoryId, seq } from "./index.js";

export function createUser(overrides?: Partial<User>): User {
  const n = seq();
  const now = new Date();

  return {
    id: factoryId(),
    name: `Test User ${n}`,
    email: `user-${n}@test.example`,
    passwordHash: null,
    emailVerified: false,
    emailVerifiedAt: null,
    status: "ACTIVE",
    image: null,
    role: "user",
    adminRole: null,
    banned: false,
    banReason: null,
    banExpiresAt: null,
    activeOrganizationId: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}
