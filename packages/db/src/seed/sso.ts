/**
 * Phase 6: Seed SSO configuration for detected providers.
 *
 * Scans environment for OIDC provider credentials and, when found, creates:
 *   - SsoConfig per detected provider (Google, Microsoft, Clever, ClassLink)
 *   - Verified SsoDomain for the primary provider
 *   - SsoRoleMapping rules (education-oriented attribute -> role mappings)
 *   - SsoIdentity links for a subset of dev users
 *   - ScimConfig for the primary provider (with a known dev token)
 *   - OrganizationAuditLog entries for realism
 *
 * User SSO assignment strategy:
 *   +-----------------------+--------------------------------------------+
 *   | User                  | Assignment                                 |
 *   +-----------------------+--------------------------------------------+
 *   | org-admin@local.dev   | Primary provider (SSO-linked)              |
 *   | teacher1@local.dev    | Primary provider (SSO-linked)              |
 *   | teacher2@local.dev    | Password-only (no SSO)                     |
 *   | students 1-4          | Primary provider (auto-provisioned)        |
 *   | students 5-8          | Secondary provider / primary + roleOverride|
 *   | students 9-16         | Password-only (no SSO, unassigned)         |
 *   +-----------------------+--------------------------------------------+
 *
 * Skipped entirely when no provider credentials are detected in env.
 */
import crypto from "node:crypto";
import type { Prisma } from "../generated/client.js";

// ─── Types ─────────────────────────────────────────────────────

interface ProviderSpec {
  provider: "GOOGLE_OIDC" | "MICROSOFT_OIDC" | "CLEVER" | "CLASSLINK";
  protocol: "OIDC";
  label: string;
  envClientId: string;
  envClientSecret: string;
  /** OIDC issuer URL for discovery/JWKS. Omit for providers that need runtime computation (e.g. Microsoft tenant). */
  issuerUrl?: string;
  /** Whether this provider supports email-domain discovery. */
  supportsDomainDiscovery: boolean;
}

interface DetectedProvider extends ProviderSpec {
  clientId: string;
  clientSecret: string;
}

export interface SeedSsoResult {
  providers: number;
  configs: number;
  domains: number;
  roleMappings: number;
  identities: number;
  scimConfigs: number;
  auditLogs: number;
}

// ─── Provider registry ─────────────────────────────────────────

const PROVIDER_SPECS: ProviderSpec[] = [
  {
    provider: "GOOGLE_OIDC",
    protocol: "OIDC",
    label: "Google Workspace",
    envClientId: "GOOGLE_CLIENT_ID",
    envClientSecret: "GOOGLE_CLIENT_SECRET",
    issuerUrl: "https://accounts.google.com",
    supportsDomainDiscovery: true,
  },
  {
    provider: "MICROSOFT_OIDC",
    protocol: "OIDC",
    label: "Microsoft Entra ID",
    envClientId: "MICROSOFT_CLIENT_ID",
    envClientSecret: "MICROSOFT_CLIENT_SECRET",
    // issuerUrl computed at seed time from MICROSOFT_TENANT_ID env var
    supportsDomainDiscovery: true,
  },
  {
    provider: "CLEVER",
    protocol: "OIDC",
    label: "Clever",
    envClientId: "CLEVER_CLIENT_ID",
    envClientSecret: "CLEVER_CLIENT_SECRET",
    issuerUrl: "https://clever.com",
    supportsDomainDiscovery: false, // Clever uses its own portal
  },
  {
    provider: "CLASSLINK",
    protocol: "OIDC",
    label: "ClassLink",
    envClientId: "CLASSLINK_CLIENT_ID",
    envClientSecret: "CLASSLINK_CLIENT_SECRET",
    issuerUrl: "https://launchpad.classlink.com",
    supportsDomainDiscovery: false,
  },
];

// ─── Constants ─────────────────────────────────────────────────

const DEV_DOMAIN = "local.dev";
const DEV_SCIM_TOKEN = "scim-dev-token-thorneai-2024";
const NUM_SSO_STUDENTS = 8; // students 1-8 get SSO; 9-16 stay password-only

// ─── Helpers ───────────────────────────────────────────────────

function hashScimToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * Returns a deterministic fake provider user ID for dev seeding.
 * Each provider uses a different format to match real-world patterns.
 */
function fakeProviderUserId(provider: string, index: number): string {
  const pad = (n: number, len: number) => String(n).padStart(len, "0");

  switch (provider) {
    case "GOOGLE_OIDC":
      // Google uses numeric strings
      return `1177302948472938${pad(index, 5)}`;
    case "MICROSOFT_OIDC":
      // Microsoft uses OID UUIDs
      return `00000000-0000-0000-0000-${pad(index, 12)}`;
    case "CLEVER":
      return `clv_dev_${pad(index, 8)}`;
    case "CLASSLINK":
      return `cl_dev_${pad(index, 8)}`;
    default:
      return `dev_${provider}_${index}`;
  }
}

/**
 * Simulate IDP attributes that the role-mapping engine would receive.
 * These match the role-mapping rules created below.
 */
function fakeIdpAttributes(
  provider: string,
  email: string,
  name: string,
  role: "ORG_ADMIN" | "TEACHER" | "STUDENT",
  index: number,
): Record<string, unknown> {
  const base = { email, name, email_verified: true };

  if (provider === "GOOGLE_OIDC") {
    return {
      ...base,
      sub: fakeProviderUserId(provider, index),
      hd: DEV_DOMAIN,
      picture: `https://lh3.googleusercontent.com/a/default-user`,
      organizationTitle:
        role === "ORG_ADMIN"
          ? "Administrator"
          : role === "TEACHER"
            ? "Teacher"
            : "Student",
    };
  }

  if (provider === "MICROSOFT_OIDC") {
    return {
      ...base,
      oid: fakeProviderUserId(provider, index),
      tid: process.env.MICROSOFT_TENANT_ID || "common",
      jobTitle:
        role === "ORG_ADMIN"
          ? "Administrator"
          : role === "TEACHER"
            ? "Teacher"
            : "Student",
      department:
        role === "TEACHER" || role === "ORG_ADMIN" ? "Faculty" : "Students",
    };
  }

  // Clever / ClassLink use simpler role strings
  return {
    ...base,
    role:
      role === "ORG_ADMIN"
        ? "district_admin"
        : role === "TEACHER"
          ? "teacher"
          : "student",
  };
}

// ─── Role-mapping definitions per provider ─────────────────────

function getRoleMappings(provider: string) {
  if (provider === "GOOGLE_OIDC") {
    return [
      {
        attribute: "organizationTitle",
        operator: "EQUALS" as const,
        value: "Administrator",
        role: "ORG_ADMIN" as const,
        priority: 1,
      },
      {
        attribute: "organizationTitle",
        operator: "EQUALS" as const,
        value: "Teacher",
        role: "TEACHER" as const,
        priority: 2,
      },
      {
        attribute: "organizationTitle",
        operator: "CONTAINS" as const,
        value: "Instructor",
        role: "TEACHER" as const,
        priority: 3,
      },
    ];
  }

  if (provider === "MICROSOFT_OIDC") {
    return [
      {
        attribute: "jobTitle",
        operator: "EQUALS" as const,
        value: "Administrator",
        role: "ORG_ADMIN" as const,
        priority: 1,
      },
      {
        attribute: "jobTitle",
        operator: "EQUALS" as const,
        value: "Teacher",
        role: "TEACHER" as const,
        priority: 2,
      },
      {
        attribute: "department",
        operator: "CONTAINS" as const,
        value: "Faculty",
        role: "TEACHER" as const,
        priority: 3,
      },
      {
        attribute: "jobTitle",
        operator: "STARTS_WITH" as const,
        value: "Prof",
        role: "TEACHER" as const,
        priority: 4,
      },
    ];
  }

  // Clever / ClassLink
  return [
    {
      attribute: "role",
      operator: "EQUALS" as const,
      value: "district_admin",
      role: "ORG_ADMIN" as const,
      priority: 1,
    },
    {
      attribute: "role",
      operator: "EQUALS" as const,
      value: "teacher",
      role: "TEACHER" as const,
      priority: 2,
    },
  ];
}

// ─── Detection ─────────────────────────────────────────────────

function detectProviders(): DetectedProvider[] {
  const detected: DetectedProvider[] = [];

  for (const spec of PROVIDER_SPECS) {
    const clientId = process.env[spec.envClientId];
    const clientSecret = process.env[spec.envClientSecret];

    if (clientId && clientSecret) {
      detected.push({ ...spec, clientId, clientSecret });
    }
  }

  return detected;
}

// ─── Main ──────────────────────────────────────────────────────

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- seed data uses loose types throughout
export async function seedSso(prisma: any): Promise<SeedSsoResult | null> {
  const detected = detectProviders();

  if (detected.length === 0) {
    console.log(
      "  [sso] No SSO provider credentials found in env — skipping",
    );
    console.log(
      "  [sso] Set GOOGLE_CLIENT_ID + GOOGLE_CLIENT_SECRET (or Microsoft, Clever, ClassLink) to enable",
    );
    return null;
  }

  // Find the dev org created by Phase 5
  const org = await prisma.organization.findUnique({
    where: { slug: "test-org" },
    select: { id: true },
  });

  if (!org) {
    console.log(
      "  [sso] No dev organization found (slug: test-org) — run Phase 5 first",
    );
    return null;
  }

  const orgId = org.id;
  const result: SeedSsoResult = {
    providers: detected.length,
    configs: 0,
    domains: 0,
    roleMappings: 0,
    identities: 0,
    scimConfigs: 0,
    auditLogs: 0,
  };

  console.log(
    `  [sso] Detected ${detected.length} provider(s): ${detected.map((p) => p.label).join(", ")}`,
  );

  const primary = detected[0];
  const secondary = detected.length > 1 ? detected[1] : null;

  // ── 1. SsoConfig per provider ────────────────────────────────

  const configMap = new Map<string, { id: string; provider: string }>();

  for (const p of detected) {
    // Compute issuerUrl: use static value from spec, or compute for Microsoft
    const issuerUrl =
      p.issuerUrl ??
      (p.provider === "MICROSOFT_OIDC"
        ? `https://login.microsoftonline.com/${process.env.MICROSOFT_TENANT_ID ?? "common"}/v2.0`
        : undefined);

    const config = await prisma.ssoConfig.upsert({
      where: {
        organizationId_provider: {
          organizationId: orgId,
          provider: p.provider,
        },
      },
      create: {
        organizationId: orgId,
        provider: p.provider,
        protocol: p.protocol,
        clientId: p.clientId,
        clientSecret: p.clientSecret,
        ...(issuerUrl && { issuerUrl }),
        provisioningMode: "AUTO_PROVISION",
        passwordFallback: true,
        defaultRole: "STUDENT",
        sessionTtlHours: 24,
        enforceSSO: false,
        enabled: true,
        verifiedAt: new Date(),
      },
      update: {
        clientId: p.clientId,
        clientSecret: p.clientSecret,
        ...(issuerUrl && { issuerUrl }),
        enabled: true,
      },
      select: { id: true, provider: true },
    });

    configMap.set(p.provider, config);
    result.configs++;
    console.log(`  [sso] + SsoConfig: ${p.label} (${config.id})`);
  }

  // ── 2. Verified SsoDomain for primary provider ───────────────
  // Only the first domain-capable provider claims the dev domain.
  // In production, a school domain maps to exactly one SSO config.

  const primaryConfig = configMap.get(primary.provider)!;

  if (primary.supportsDomainDiscovery) {
    await prisma.ssoDomain.upsert({
      where: { domain: DEV_DOMAIN },
      create: {
        domain: DEV_DOMAIN,
        ssoConfigId: primaryConfig.id,
        organizationId: orgId,
        verificationToken: crypto.randomUUID(),
        verificationStatus: "VERIFIED",
        verifiedAt: new Date(),
        lastCheckedAt: new Date(),
      },
      update: {
        ssoConfigId: primaryConfig.id,
        verificationStatus: "VERIFIED",
        verifiedAt: new Date(),
      },
    });
    result.domains++;
    console.log(
      `  [sso] + SsoDomain: ${DEV_DOMAIN} -> ${primary.label} (verified)`,
    );
  }

  // ── 3. SsoRoleMappings ───────────────────────────────────────

  for (const [provider, config] of configMap) {
    // Clear existing mappings for idempotent re-runs
    await prisma.ssoRoleMapping.deleteMany({
      where: { ssoConfigId: config.id },
    });

    const mappings = getRoleMappings(provider);

    await prisma.ssoRoleMapping.createMany({
      data: mappings.map((m) => ({ ssoConfigId: config.id, ...m })),
    });

    result.roleMappings += mappings.length;
    console.log(
      `  [sso] + ${mappings.length} role mappings for ${provider}`,
    );
  }

  // ── 4. SsoIdentity — link dev users to providers ─────────────
  // Fetch the users created in Phase 5 so we can link them.

  const orgAdmin = await prisma.user.findUnique({
    where: { email: "org-admin@local.dev" },
    select: { id: true, name: true },
  });
  const teacher1 = await prisma.user.findUnique({
    where: { email: "teacher1@local.dev" },
    select: { id: true, name: true },
  });

  const allStudents: Array<{
    id: string;
    name: string;
    email: string;
  }> = [];
  for (let i = 1; i <= NUM_SSO_STUDENTS; i++) {
    const email = `student${i}@local.dev`;
    const student = await prisma.user.findUnique({
      where: { email },
      select: { id: true, name: true },
    });
    if (student) {
      allStudents.push({ ...student, email });
    }
  }

  // Group A: primary provider (org-admin, teacher1, students 1-4)
  const primaryLinkTargets = [
    orgAdmin && {
      user: orgAdmin,
      email: "org-admin@local.dev",
      role: "ORG_ADMIN" as const,
      idx: 1,
    },
    teacher1 && {
      user: teacher1,
      email: "teacher1@local.dev",
      role: "TEACHER" as const,
      idx: 2,
    },
    ...allStudents.slice(0, 4).map((s, i) => ({
      user: s,
      email: s.email,
      role: "STUDENT" as const,
      idx: i + 3,
    })),
  ].filter(Boolean) as Array<{
    user: { id: string; name: string };
    email: string;
    role: "ORG_ADMIN" | "TEACHER" | "STUDENT";
    idx: number;
  }>;

  for (const { user, email, role, idx } of primaryLinkTargets) {
    await prisma.ssoIdentity.upsert({
      where: {
        provider_providerUserId: {
          provider: primary.provider,
          providerUserId: fakeProviderUserId(primary.provider, idx),
        },
      },
      create: {
        userId: user.id,
        provider: primary.provider,
        providerUserId: fakeProviderUserId(primary.provider, idx),
        email,
        attributes: fakeIdpAttributes(
          primary.provider,
          email,
          user.name || email,
          role,
          idx,
        ),
        linkedAt: new Date(),
        lastLoginAt: new Date(),
      },
      update: {
        userId: user.id,
        email,
        attributes: fakeIdpAttributes(
          primary.provider,
          email,
          user.name || email,
          role,
          idx,
        ),
        lastLoginAt: new Date(),
      },
    });
    result.identities++;
  }

  console.log(
    `  [sso] + ${primaryLinkTargets.length} users linked to ${primary.label}`,
  );

  // Group B: students 5-8 — secondary provider (or primary) with ssoRoleOverride
  const overrideStudents = allStudents.slice(4, 8);
  const overrideProvider = secondary || primary;

  for (let i = 0; i < overrideStudents.length; i++) {
    const student = overrideStudents[i];
    const idx = i + 20; // offset to avoid ID collision with group A

    await prisma.ssoIdentity.upsert({
      where: {
        provider_providerUserId: {
          provider: overrideProvider.provider,
          providerUserId: fakeProviderUserId(overrideProvider.provider, idx),
        },
      },
      create: {
        userId: student.id,
        provider: overrideProvider.provider,
        providerUserId: fakeProviderUserId(overrideProvider.provider, idx),
        email: student.email,
        attributes: fakeIdpAttributes(
          overrideProvider.provider,
          student.email,
          student.name || student.email,
          "STUDENT",
          idx,
        ),
        linkedAt: new Date(),
        lastLoginAt: new Date(),
      },
      update: {
        userId: student.id,
        email: student.email,
        attributes: fakeIdpAttributes(
          overrideProvider.provider,
          student.email,
          student.name || student.email,
          "STUDENT",
          idx,
        ),
        lastLoginAt: new Date(),
      },
    });
    result.identities++;

    // Mark their org membership as role-overridden
    await prisma.organizationMember.updateMany({
      where: { organizationId: orgId, userId: student.id },
      data: { ssoRoleOverride: true },
    });
  }

  if (overrideStudents.length > 0) {
    const lbl = secondary
      ? secondary.label
      : `${primary.label} (role override)`;
    console.log(
      `  [sso] + ${overrideStudents.length} students linked to ${lbl} with ssoRoleOverride=true`,
    );
  }

  // ── 5. ScimProvider for primary provider ─────────────────────
  //
  // @better-auth/scim writes a single `ScimProvider` row per provider
  // connection — one row mints the bearer token used by the IdP for
  // SCIM /Users + /Groups calls. `storeSCIMToken: "hashed"` in the plugin
  // config means the column holds the SHA-256 of the raw token; we mirror
  // that here.

  await prisma.scimProvider.upsert({
    where: { providerId: primaryConfig.id },
    create: {
      providerId: primaryConfig.id,
      scimToken: hashScimToken(DEV_SCIM_TOKEN),
      organizationId: orgId,
    },
    update: {
      scimToken: hashScimToken(DEV_SCIM_TOKEN),
      organizationId: orgId,
    },
  });
  result.scimConfigs++;
  console.log(
    `  [sso] + ScimProvider for ${primary.label} (bearer: ${DEV_SCIM_TOKEN})`,
  );

  // ── 6. Audit log entries (only on first run) ─────────────────

  // Phase 2 of the audit-log rework (2026-04-27) renamed SsoAuditLog →
  // OrganizationAuditLog and added three NOT NULL denormalized columns.
  // This seed bypasses the production `emitAuditEvent` helper (which lives
  // in apps/auth and would create a package cycle), so we hardcode
  // sensible placeholders. Real-traffic rows go through the helper and get
  // properly rendered via @thorneai/types/audit-labels.
  const existingLogs = await prisma.organizationAuditLog.count({
    where: { organizationId: orgId },
  });

  // Minimal label/category resolver for the small set of events this seed emits.
  const seedAuditMeta: Record<string, { category: string; label: string }> = {
    SSO_CONFIG_CREATED: { category: "sso", label: "SSO config created (seed)" },
    SSO_CONFIG_ENABLED: { category: "sso", label: "SSO config enabled (seed)" },
    DOMAIN_VERIFICATION_INITIATED: {
      category: "sso",
      label: "Domain verification initiated (seed)",
    },
    DOMAIN_VERIFIED: { category: "sso", label: "Domain verified (seed)" },
    SSO_LOGIN_SUCCESS: { category: "auth", label: "SSO sign-in (seed)" },
    SCIM_SYNC_COMPLETED: { category: "scim", label: "SCIM sync (seed)" },
  };
  const decorate = (entry: Record<string, unknown>) => {
    const event = entry.event as string;
    const meta = seedAuditMeta[event] ?? {
      category: "system",
      label: `${event} (seed)`,
    };
    return {
      ...entry,
      category: meta.category,
      actionLabel: meta.label,
      summary: `[seed] ${meta.label}${
        entry.organizationId ? ` for org ${entry.organizationId}` : ""
      }`,
    };
  };

  if (existingLogs === 0) {
    const now = new Date();
    const auditEntries: Array<Record<string, unknown>> = [
      {
        organizationId: orgId,
        actorType: "SYSTEM_ADMIN",
        event: "SSO_CONFIG_CREATED",
        metadata: { provider: primary.provider, label: primary.label },
        createdAt: new Date(now.getTime() - 3600_000), // 1 hour ago
      },
      {
        organizationId: orgId,
        actorType: "SYSTEM_ADMIN",
        event: "SSO_CONFIG_ENABLED",
        metadata: { provider: primary.provider },
        createdAt: new Date(now.getTime() - 3500_000),
      },
      {
        organizationId: orgId,
        actorType: "SYSTEM_ADMIN",
        event: "DOMAIN_VERIFICATION_INITIATED",
        metadata: { domain: DEV_DOMAIN },
        createdAt: new Date(now.getTime() - 3400_000),
      },
      {
        organizationId: orgId,
        actorType: "SYSTEM",
        event: "DOMAIN_VERIFIED",
        metadata: { domain: DEV_DOMAIN },
        createdAt: new Date(now.getTime() - 3300_000),
      },
    ];

    // SSO login events for linked users
    if (orgAdmin) {
      auditEntries.push({
        organizationId: orgId,
        userId: orgAdmin.id,
        actorType: "USER",
        actorId: orgAdmin.id,
        event: "SSO_LOGIN_SUCCESS",
        metadata: {
          provider: primary.provider,
          email: "org-admin@local.dev",
        },
        ipAddress: "127.0.0.1",
        createdAt: new Date(now.getTime() - 1800_000),
      });
    }
    if (teacher1) {
      auditEntries.push({
        organizationId: orgId,
        userId: teacher1.id,
        actorType: "USER",
        actorId: teacher1.id,
        event: "SSO_LOGIN_SUCCESS",
        metadata: {
          provider: primary.provider,
          email: "teacher1@local.dev",
        },
        ipAddress: "127.0.0.1",
        createdAt: new Date(now.getTime() - 1200_000),
      });
    }

    // SCIM sync event
    auditEntries.push({
      organizationId: orgId,
      actorType: "SCIM",
      event: "SCIM_SYNC_COMPLETED",
      metadata: { totalUsers: result.identities, totalGroups: 0 },
      createdAt: new Date(now.getTime() - 600_000),
    });

    await prisma.organizationAuditLog.createMany({
      data: auditEntries.map(
        decorate,
      ) as Prisma.OrganizationAuditLogCreateManyInput[],
    });
    result.auditLogs = auditEntries.length;
    console.log(`  [sso] + ${result.auditLogs} audit log entries`);
  } else {
    console.log(
      `  [sso] - Audit logs already exist (${existingLogs}) — skipping`,
    );
  }

  // ── 7. Summary ───────────────────────────────────────────────

  console.log("\n  === Dev SSO Credentials ===\n");
  console.log("  SSO-linked users:");
  console.log(`    org-admin@local.dev   -> ${primary.label}`);
  console.log(`    teacher1@local.dev    -> ${primary.label}`);
  for (let i = 1; i <= 4; i++) {
    console.log(`    student${i}@local.dev     -> ${primary.label}`);
  }

  const overrideLbl = secondary ? secondary.label : primary.label;
  for (let i = 5; i <= 8; i++) {
    console.log(
      `    student${i}@local.dev     -> ${overrideLbl} (role override)`,
    );
  }

  console.log("\n  Password-only users (no SSO):");
  console.log("    teacher2@local.dev");
  for (let i = 9; i <= 16; i++) {
    console.log(`    student${i}@local.dev`);
  }

  console.log(`\n  SCIM bearer token: ${DEV_SCIM_TOKEN}`);
  if (primary.supportsDomainDiscovery) {
    console.log(`  Domain discovery: ${DEV_DOMAIN} -> ${primary.label}`);
  }
  console.log("");

  return result;
}
