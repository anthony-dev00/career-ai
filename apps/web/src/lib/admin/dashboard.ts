import { prisma } from "@/lib/prisma";

function toInviteStatus(redeemedAt: Date | null, expiresAt: Date) {
  if (redeemedAt) return "redeemed" as const;
  if (expiresAt.getTime() < Date.now()) return "expired" as const;
  return "pending" as const;
}

async function getCurriculumStats() {
  const [templates, units, lessons, recentTemplates] = await prisma.$transaction([
    prisma.curriculumTemplate.count(),
    prisma.curriculumUnit.count(),
    prisma.curriculumLesson.count({ where: { archivedAt: null } }),
    prisma.curriculumTemplate.findMany({
      orderBy: { updatedAt: "desc" },
      take: 5,
      select: {
        id: true,
        name: true,
        slug: true,
        modelType: true,
        isPublished: true,
        updatedAt: true,
      },
    }),
  ]);

  return {
    kpis: { templates, units, lessons },
    recentTemplates: recentTemplates.map((template) => ({
      id: template.id,
      name: template.name,
      slug: template.slug,
      modelType: template.modelType,
      isPublished: template.isPublished,
      updatedAt: template.updatedAt.toISOString(),
    })),
  };
}

export async function getDashboardSummary(organizationIds?: string[]) {
  const orgFilter =
    organizationIds !== undefined
      ? { organizationId: { in: organizationIds } }
      : undefined;

  const orgWhere =
    organizationIds !== undefined ? { id: { in: organizationIds } } : undefined;

  // Curriculum content is platform-global (no organizationId column on
  // CurriculumTemplate). Surface it only for global-scope roles (OWNER,
  // ADMIN). Org-scoped roles (ACCOUNT_MANAGER, SUPPORT) lack CURRICULUM_VIEW
  // in PERMISSION_MATRIX, so we omit it for them.
  const isGlobalScope = organizationIds === undefined;

  // Fire the core $transaction and the curriculum stats concurrently so
  // global-scope users (OWNER / ADMIN) pay one round-trip of wall-time
  // instead of two. The two queries are independent — dashboard KPI tiles
  // do not need a single consistent snapshot across both result sets.
  const [coreResults, curriculum] = await Promise.all([
    prisma.$transaction([
      prisma.organization.count({ where: orgWhere }),
      prisma.organizationMember.count({ where: orgFilter }),
      prisma.userInvite.count({
        where: {
          // Dashboard tile counts org-scoped invites only.
          adminRole: null,
          redeemedAt: null,
          expiresAt: { gt: new Date() },
          ...(orgFilter
            ? { organizationId: orgFilter.organizationId }
            : { organizationId: { not: null } }),
        },
      }),
      prisma.adminSimulationGenerationBatch.count({
        where: {
          status: { in: ["queued", "running"] },
        },
      }),
      prisma.organization.findMany({
        orderBy: { createdAt: "desc" },
        take: 5,
        where: orgWhere,
        select: {
          id: true,
          name: true,
          createdAt: true,
          _count: {
            select: { members: true },
          },
        },
      }),
      prisma.userInvite.findMany({
        orderBy: { createdAt: "desc" },
        take: 5,
        where: {
          adminRole: null,
          ...(orgFilter
            ? { organizationId: orgFilter.organizationId }
            : { organizationId: { not: null } }),
        },
        select: {
          id: true,
          email: true,
          expiresAt: true,
          redeemedAt: true,
          organization: {
            select: {
              name: true,
            },
          },
        },
      }),
      prisma.adminSimulationGenerationBatch.findMany({
        orderBy: { updatedAt: "desc" },
        take: 5,
        select: {
          id: true,
          status: true,
          progressPercent: true,
          totalItems: true,
          completedItems: true,
          failedItems: true,
          updatedAt: true,
        },
      }),
    ]),
    isGlobalScope ? getCurriculumStats() : Promise.resolve(null),
  ]);

  const [
    organizations,
    members,
    pendingInvites,
    activeGenerationBatches,
    recentOrganizations,
    recentInvites,
    generationBatches,
  ] = coreResults;

  return {
    kpis: {
      organizations,
      members,
      pendingInvites,
      activeGenerationBatches,
    },
    curriculum,
    recentOrganizations: recentOrganizations.map((organization) => ({
      id: organization.id,
      name: organization.name,
      createdAt: organization.createdAt.toISOString(),
      membersCount: organization._count.members,
    })),
    recentInvites: recentInvites.map((invite) => ({
      id: invite.id,
      email: invite.email,
      // Filtered above to org-scoped invites; non-null assert is safe.
      organizationName: invite.organization!.name,
      expiresAt: invite.expiresAt.toISOString(),
      status: toInviteStatus(invite.redeemedAt, invite.expiresAt),
    })),
    generationBatches: generationBatches.map((batch) => ({
      id: batch.id,
      status: batch.status,
      progressPercent: batch.progressPercent,
      totalItems: batch.totalItems,
      completedItems: batch.completedItems,
      failedItems: batch.failedItems,
      updatedAt: batch.updatedAt.toISOString(),
    })),
  };
}

export async function getContentManagerDashboard() {
  const [curriculumTemplates, simulationTemplates, activeGenerationBatches, generationBatches] =
    await prisma.$transaction([
      prisma.curriculumTemplate.count(),
      prisma.readyMadeWorkSimulation.count(),
      prisma.adminSimulationGenerationBatch.count({
        where: {
          status: { in: ["queued", "running"] },
        },
      }),
      prisma.adminSimulationGenerationBatch.findMany({
        orderBy: { updatedAt: "desc" },
        take: 5,
        select: {
          id: true,
          status: true,
          progressPercent: true,
          totalItems: true,
          completedItems: true,
          failedItems: true,
          updatedAt: true,
        },
      }),
    ]);

  return {
    kpis: {
      curriculumTemplates,
      simulationTemplates,
      activeGenerationBatches,
    },
    generationBatches: generationBatches.map((batch) => ({
      id: batch.id,
      status: batch.status,
      progressPercent: batch.progressPercent,
      totalItems: batch.totalItems,
      completedItems: batch.completedItems,
      failedItems: batch.failedItems,
      updatedAt: batch.updatedAt.toISOString(),
    })),
  };
}

/** @deprecated Use getDashboardSummary instead */
export async function getAdminDashboardSummary() {
  return getDashboardSummary();
}
