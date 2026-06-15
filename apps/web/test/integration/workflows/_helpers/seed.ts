/**
 * Shared seed helpers for the workflow integration test suite.
 *
 * Workflow tests sit one level above route-level integration tests: they
 * exercise the full lifecycle from cold start through lesson completion,
 * end-to-end, against the real test Postgres + Redis. To keep individual
 * tests focused and readable we centralise the most-used fixtures here.
 *
 * Conventions
 *   - Every helper takes an explicit options object so tests can pin every
 *     field they care about — no hidden defaults that drift over time.
 *   - Helpers return the inserted row(s) verbatim from Prisma, so tests can
 *     pass them straight to other helpers without re-fetching.
 *   - Email addresses include a unique suffix to keep tests robust against
 *     accidental cross-test contamination if `resetDatabase` ever skips a
 *     table. The vitest setup TRUNCATEs CASCADE before each test, but the
 *     uniqueness is cheap insurance.
 *   - We seed `Account` rows with a real better-auth–compatible password
 *     hash so password-verification helpers can be used directly without a
 *     network round-trip to apps/auth.
 */
import crypto from "node:crypto";

import {
  AdminRole,
  OrganizationMemberRole,
  OrganizationMemberStatus,
  type Class,
  type Organization,
  type OrganizationMember,
  type SsoConfig,
  type User,
  type UserInvite,
} from "@thorneai/db";
import { hashPassword } from "@better-auth/utils/password";

import { prisma } from "@/lib/prisma";

// ─── Cleanup ──────────────────────────────────────────────────────────────

/**
 * Hard-resets the rows the workflow suite touches.
 *
 * The vitest `setupFiles` already calls `resetDatabase()` before every test
 * file, but call this from individual `beforeEach` blocks if you need a
 * blank slate between tests within the same file. Keep the table list in
 * dependency order (FK children first) so `deleteMany` can run without
 * `TRUNCATE CASCADE`.
 */
export async function resetWorkflowDB(): Promise<void> {
  await prisma.$transaction([
    prisma.classEnrollment.deleteMany(),
    prisma.classCurriculumLesson.deleteMany(),
    prisma.classCurriculumWeek.deleteMany(),
    prisma.classCurriculumUnit.deleteMany(),
    prisma.classCurriculum.deleteMany(),
    prisma.class.deleteMany(),
    prisma.userInvite.deleteMany(),
    prisma.passwordResetToken.deleteMany(),
    prisma.organizationAuditLog.deleteMany(),
    prisma.adminAuditLog.deleteMany(),
    prisma.ssoIdentity.deleteMany(),
    prisma.ssoRoleMapping.deleteMany(),
    prisma.ssoCertificate.deleteMany(),
    prisma.ssoDomain.deleteMany(),
    prisma.ssoConfig.deleteMany(),
    prisma.organizationMember.deleteMany(),
    prisma.organization.deleteMany(),
    prisma.session.deleteMany(),
    prisma.account.deleteMany(),
    prisma.user.deleteMany(),
  ]);
}

// ─── Identity helpers ─────────────────────────────────────────────────────

function uniq(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function emailFor(role: string): string {
  return `${uniq(role.toLowerCase())}@workflow.test.example`;
}

// ─── User + credential helpers ────────────────────────────────────────────

export interface SeededUserWithPassword {
  user: User;
  password: string;
  /** The Account.id for the credential row — useful for direct verifyPassword calls. */
  accountId: string;
}

/**
 * Creates a User + credential Account row using better-auth's password
 * hasher. The hash format matches what
 * `apps/web/src/app/api/auth/reset-password/route.ts` writes after a reset
 * — i.e. `verifyPassword(account.password, plaintext)` is a faithful proxy
 * for "this user can sign in via /api/auth/sign-in/email".
 */
export async function seedUserWithPassword(opts: {
  email?: string;
  name?: string;
  password?: string;
  role?: "user" | "admin";
  adminRole?: AdminRole | null;
  emailVerified?: boolean;
  banned?: boolean;
  banExpiresAt?: Date | null;
  activeOrganizationId?: string | null;
}): Promise<SeededUserWithPassword> {
  const password = opts.password ?? "Workflow-Password-1";
  const email = (opts.email ?? emailFor("user")).toLowerCase();
  const user = await prisma.user.create({
    data: {
      email,
      name: opts.name ?? "Workflow User",
      role: opts.role ?? "user",
      adminRole: opts.adminRole ?? null,
      emailVerified: opts.emailVerified ?? true,
      banned: opts.banned ?? false,
      banExpiresAt: opts.banExpiresAt ?? null,
      activeOrganizationId: opts.activeOrganizationId ?? null,
    },
  });

  const accountId = `cred-${user.id}`;
  await prisma.account.create({
    data: {
      id: accountId,
      providerId: "credential",
      accountId: user.id,
      userId: user.id,
      password: await hashPassword(password),
    },
  });

  return { user, password, accountId };
}

// ─── OWNER / first-admin helpers ──────────────────────────────────────────

export interface SeededWorkspaceOwner extends SeededUserWithPassword {}

/**
 * Creates the OWNER admin row directly in the DB — no proxy round-trip.
 *
 * Useful for tests that need a real OWNER admin to exist (e.g. ORG_ADMIN
 * invite acceptance tests where the OWNER is the actor) without going
 * through the full `/api/admin/signup` HTTP flow which proxies to apps/auth
 * via HTTP. The cold-start signup flow itself is exercised by
 * `01-bootstrap.test.ts`.
 */
export async function seedWorkspaceOwner(
  opts: { email?: string; name?: string; password?: string } = {},
): Promise<SeededWorkspaceOwner> {
  return seedUserWithPassword({
    email: opts.email ?? `owner-${uniq("admin")}@workflow.test.example`,
    name: opts.name ?? "Workspace Owner",
    password: opts.password,
    role: "admin",
    adminRole: AdminRole.OWNER,
    emailVerified: true,
  });
}

// ─── Organization seeding ─────────────────────────────────────────────────

export interface SeededOrganization {
  organization: Organization;
  orgAdmin: SeededUserWithPassword;
  orgAdminMember: OrganizationMember;
  teacher?: SeededUserWithPassword;
  teacherMember?: OrganizationMember;
  student?: SeededUserWithPassword;
  studentMember?: OrganizationMember;
}

/**
 * Seeds an Organization with a single ORG_ADMIN and optional teacher /
 * student fixtures. The created users have `activeOrganizationId` pointing
 * at this org so session-mock helpers can drop them in directly.
 */
export async function seedOrganization(opts: {
  name?: string;
  slug?: string;
  withTeacher?: boolean;
  withStudent?: boolean;
  createdByUserId?: string | null;
} = {}): Promise<SeededOrganization> {
  const slug = opts.slug ?? uniq("org");
  const organization = await prisma.organization.create({
    data: {
      name: opts.name ?? "Workflow Organization",
      slug,
      loginSlug: `login-${slug}`,
      tokenStartDate: new Date(),
      createdByUserId: opts.createdByUserId ?? null,
    },
  });

  const orgAdmin = await seedUserWithPassword({
    email: `orgadmin-${slug}@workflow.test.example`,
    name: "Org Admin",
    activeOrganizationId: organization.id,
  });
  const orgAdminMember = await prisma.organizationMember.create({
    data: {
      organizationId: organization.id,
      userId: orgAdmin.user.id,
      role: OrganizationMemberRole.ORG_ADMIN,
      status: OrganizationMemberStatus.ACTIVE,
      joinedAt: new Date(),
    },
  });

  const result: SeededOrganization = {
    organization,
    orgAdmin,
    orgAdminMember,
  };

  if (opts.withTeacher) {
    const teacher = await seedUserWithPassword({
      email: `teacher-${slug}@workflow.test.example`,
      name: "Workflow Teacher",
      activeOrganizationId: organization.id,
    });
    const teacherMember = await prisma.organizationMember.create({
      data: {
        organizationId: organization.id,
        userId: teacher.user.id,
        role: OrganizationMemberRole.TEACHER,
        status: OrganizationMemberStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    result.teacher = teacher;
    result.teacherMember = teacherMember;
  }

  if (opts.withStudent) {
    const student = await seedUserWithPassword({
      email: `student-${slug}@workflow.test.example`,
      name: "Workflow Student",
      activeOrganizationId: organization.id,
    });
    const studentMember = await prisma.organizationMember.create({
      data: {
        organizationId: organization.id,
        userId: student.user.id,
        role: OrganizationMemberRole.STUDENT,
        status: OrganizationMemberStatus.ACTIVE,
        joinedAt: new Date(),
      },
    });
    result.student = student;
    result.studentMember = studentMember;
  }

  return result;
}

/**
 * Adds a member to an existing org with the given role. Returns both the
 * created User and the OrganizationMember row.
 */
export async function addOrgMember(opts: {
  organizationId: string;
  role: OrganizationMemberRole;
  email?: string;
  name?: string;
  password?: string;
}): Promise<{
  user: SeededUserWithPassword;
  member: OrganizationMember;
}> {
  const user = await seedUserWithPassword({
    email: opts.email,
    name: opts.name ?? `Workflow ${opts.role}`,
    password: opts.password,
    activeOrganizationId: opts.organizationId,
  });
  const member = await prisma.organizationMember.create({
    data: {
      organizationId: opts.organizationId,
      userId: user.user.id,
      role: opts.role,
      status: OrganizationMemberStatus.ACTIVE,
      joinedAt: new Date(),
    },
  });
  return { user, member };
}

// ─── Class seeding ────────────────────────────────────────────────────────

export interface SeededClass {
  cls: Class;
  enrollments: { id: string; studentId: string }[];
}

export async function seedClass(opts: {
  organizationId: string;
  teacherId: string;
  name?: string;
  startsAt?: Date | null;
  studentIds?: string[];
}): Promise<SeededClass> {
  const cls = await prisma.class.create({
    data: {
      organizationId: opts.organizationId,
      teacherId: opts.teacherId,
      name: opts.name ?? "Workflow Class",
      startsAt: opts.startsAt ?? null,
    },
  });

  const enrollments = [];
  for (const studentId of opts.studentIds ?? []) {
    const enrollment = await prisma.classEnrollment.create({
      data: { classId: cls.id, studentId, isActive: true },
      select: { id: true, studentId: true },
    });
    enrollments.push(enrollment);
  }

  return { cls, enrollments };
}

// ─── SSO config seeding ───────────────────────────────────────────────────

/**
 * Seeds an SsoConfig for an organization. Default shape is a SAML config
 * with `enforceSSO=true` and password fallback DISABLED — the most common
 * shape needed by the auth flow + break-glass tests.
 */
export async function seedSsoConfig(opts: {
  organizationId: string;
  primaryDomain?: string;
  enforceSSO?: boolean;
  passwordFallback?: boolean;
  breakGlassActiveUntil?: Date | null;
  breakGlassActivatedBy?: string | null;
  protocol?: "SAML" | "OIDC";
  createdByUserId?: string;
}): Promise<SsoConfig> {
  const protocol = opts.protocol ?? "SAML";
  return prisma.ssoConfig.create({
    data: {
      organizationId: opts.organizationId,
      provider: protocol === "SAML" ? "GENERIC_SAML" : "GOOGLE_OIDC",
      protocol,
      provisioningMode: "AUTO_PROVISION",
      enforceSSO: opts.enforceSSO ?? true,
      passwordFallback: opts.passwordFallback ?? false,
      enabled: true,
      verifiedAt: new Date(),
      breakGlassActiveUntil: opts.breakGlassActiveUntil ?? null,
      breakGlassActivatedBy: opts.breakGlassActivatedBy ?? null,
      primaryDomain:
        opts.primaryDomain ??
        `idp-${uniq("dom")}.workflow.test.example`,
      createdByUserId: opts.createdByUserId ?? null,
      // samlConfig / oidcConfig are stored as JSON-serialized strings (the
      // @better-auth/sso plugin reads them via a field remap and parses on
      // demand). Tests don't actually exercise the plugin's parser here —
      // they only need the column non-null for the SSO-config-exists path.
      samlConfig:
        protocol === "SAML"
          ? JSON.stringify({
              issuer: "https://idp.enterprise.example/metadata",
              entryPoint: "https://idp.enterprise.example/sso",
              cert: "PLACEHOLDER",
            })
          : null,
      oidcConfig:
        protocol === "OIDC"
          ? JSON.stringify({
              issuer: "https://idp.enterprise.example",
              clientId: "test-client-id",
              clientSecret: "test-client-secret",
            })
          : null,
    },
  });
}

// ─── Invite seeding ───────────────────────────────────────────────────────

export async function seedInvite(opts: {
  organizationId: string;
  email: string;
  name?: string;
  createdByUserId?: string | null;
  role?: OrganizationMemberRole;
  expiresInMs?: number;
  redeemedAt?: Date | null;
  revokedAt?: Date | null;
}): Promise<UserInvite> {
  const now = new Date();
  const token = crypto.randomBytes(32).toString("base64url");
  const invite = await prisma.userInvite.create({
    data: {
      organizationId: opts.organizationId,
      email: opts.email.toLowerCase(),
      name: opts.name ?? opts.email,
      token,
      expiresAt: new Date(now.getTime() + (opts.expiresInMs ?? 7 * 24 * 60 * 60 * 1000)),
      createdByUserId: opts.createdByUserId ?? null,
      redeemedAt: opts.redeemedAt ?? null,
      revokedAt: opts.revokedAt ?? null,
    },
  });

  if (opts.role) {
    await prisma.organizationMember.upsert({
      where: {
        organizationId_invitedEmail: {
          organizationId: opts.organizationId,
          invitedEmail: opts.email.toLowerCase(),
        },
      },
      create: {
        organizationId: opts.organizationId,
        invitedEmail: opts.email.toLowerCase(),
        role: opts.role,
        status: OrganizationMemberStatus.INVITED,
        invitedByUserId: opts.createdByUserId ?? null,
        joinedAt: null,
      },
      update: {
        role: opts.role,
        status: OrganizationMemberStatus.INVITED,
      },
    });
  }

  return invite;
}

// ─── Auth-session mock helpers ────────────────────────────────────────────

/**
 * Builds an `AuthSession`–shaped object suitable for `getUser`/`getSession`
 * mocks. Lets tests inject any user without going through the real cookie
 * verification path.
 *
 * The returned session matches what `claimsToSession` would emit for a JWT
 * carrying the corresponding claims, so route handlers behave identically.
 */
export function fakeSession(opts: {
  userId: string;
  email: string;
  organizationId?: string | null;
  organizationRole?: "ORG_ADMIN" | "TEACHER" | "STUDENT" | null;
  isAdmin?: boolean;
  adminRole?: AdminRole | null;
  name?: string;
}) {
  return {
    user: {
      id: opts.userId,
      email: opts.email,
      name: opts.name ?? "Test User",
      organizationId: opts.organizationId ?? null,
      organizationRole: opts.organizationRole ?? null,
      isAdmin: opts.isAdmin ?? false,
      adminRole: opts.adminRole ?? null,
    },
    rawToken: "test-jwt-not-verified",
  };
}

export const helpers = {
  resetWorkflowDB,
  seedUserWithPassword,
  seedWorkspaceOwner,
  seedOrganization,
  addOrgMember,
  seedClass,
  seedSsoConfig,
  seedInvite,
  fakeSession,
};

// ─── Audit-helper test fixtures ───────────────────────────────────────────

/**
 * TRUNCATE-CASCADE every public table — wider than `resetWorkflowDB`, which
 * lists tables explicitly and currently still references the dropped
 * `ssoAuditLog` accessor. Audit-helper tests need a clean slate without
 * tripping over Phase 2's schema migration.
 */
export async function resetTestDb(): Promise<void> {
  const tables: Array<{ tablename: string }> = await prisma.$queryRaw`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename != '_prisma_migrations'
  `;
  if (tables.length === 0) return;
  const tableNames = tables.map((t) => `"${t.tablename}"`).join(", ");
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${tableNames} CASCADE`);
}

export interface SeedUserAndOrgOptions {
  actor?: { name?: string; email?: string };
  target?: { name?: string; email?: string };
  org?: { name?: string };
}

export interface SeededUserAndOrg {
  actor: User;
  target: User;
  org: Organization;
}

/**
 * Minimal "actor + target + org" seed. Used by the audit-helper integration
 * test to assert that name denormalization happens at write time.
 */
export async function seedUserAndOrg(
  opts: SeedUserAndOrgOptions = {},
): Promise<SeededUserAndOrg> {
  const slug = uniq("audit-org");
  const org = await prisma.organization.create({
    data: {
      name: opts.org?.name ?? "Test Organization",
      slug,
      loginSlug: `login-${slug}`,
      tokenStartDate: new Date(),
    },
  });

  const actor = await prisma.user.create({
    data: {
      name: opts.actor?.name ?? "Test Actor",
      email: (opts.actor?.email ?? `actor-${slug}@test.example`).toLowerCase(),
      activeOrganizationId: org.id,
      emailVerified: true,
    },
  });

  const target = await prisma.user.create({
    data: {
      name: opts.target?.name ?? "Test Target",
      email: (opts.target?.email ?? `target-${slug}@test.example`).toLowerCase(),
      activeOrganizationId: org.id,
      emailVerified: true,
    },
  });

  return { actor, target, org };
}
