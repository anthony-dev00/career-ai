import { z } from "zod";

export const AdminApiErrorSchema = z.object({
  error: z.string(),
});

export const PaginationMetaSchema = z.object({
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
  totalPages: z.number().int().min(0),
});

export const AdminOrganizationListItemSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string().nullable(),
  tokensMonthly: z.number().int().nonnegative(),
  tokenStartDate: z.string(),
  tokenEndDate: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
  membersCount: z.number().int().nonnegative(),
  invitesCount: z.number().int().nonnegative(),
});

export const AdminOrganizationsResponseSchema = z.object({
  organizations: z.array(AdminOrganizationListItemSchema),
  meta: PaginationMetaSchema,
  filters: z.object({
    search: z.string().optional(),
    sortBy: z.enum(["name", "createdAt", "updatedAt", "tokensMonthly"]),
    sortDir: z.enum(["asc", "desc"]),
  }),
});

export const AdminOrganizationDetailMemberSchema = z.object({
  id: z.string(),
  userId: z.string().nullable(),
  status: z.string(),
  invitedEmail: z.string().nullable(),
  joinedAt: z.string().nullable(),
  suspended: z.boolean(),
  user: z
    .object({
      id: z.string(),
      name: z.string().nullable(),
      email: z.string().nullable(),
      status: z.string().nullable(),
    })
    .nullable(),
});

export const AdminOrganizationDetailInviteSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string().nullable(),
  expiresAt: z.string(),
  createdAt: z.string(),
  redeemedAt: z.string().nullable(),
});

export const AdminOrganizationDetailSchema = z.object({
  id: z.string(),
  name: z.string(),
  slug: z.string().nullable(),
  tokensMonthly: z.number().int().nonnegative(),
  tokenStartDate: z.string(),
  tokenEndDate: z.string().nullable(),
  billingModel: z.string(),
  timezone: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  dailySessionLimits: z.record(z.string(), z.number().int().nonnegative()).nullable(),
  maxConcurrentSessions: z.number().int().nonnegative(),
  creditPool: z
    .object({
      creditsTotal: z.number().int(),
      overdraftPolicy: z.string(),
    })
    .nullable(),
  members: z.array(AdminOrganizationDetailMemberSchema),
  invites: z.array(AdminOrganizationDetailInviteSchema),
});

export const AdminOrganizationDetailResponseSchema = z.object({
  organization: AdminOrganizationDetailSchema,
});

export const AdminInviteListItemSchema = z.object({
  id: z.string(),
  email: z.string(),
  name: z.string(),
  organizationId: z.string(),
  organizationName: z.string(),
  expiresAt: z.string(),
  createdAt: z.string(),
  redeemedAt: z.string().nullable(),
  status: z.enum(["pending", "redeemed", "expired", "revoked"]),
  revokedAt: z.string().nullable(),
});

export const AdminInvitesResponseSchema = z.object({
  invites: z.array(AdminInviteListItemSchema),
  meta: PaginationMetaSchema,
  filters: z.object({
    organizationId: z.string().optional(),
    status: z.enum(["all", "pending", "redeemed", "expired", "revoked"]),
  }),
});

export const AdminMemberListItemSchema = z.object({
  id: z.string(),
  status: z.string(),
  invitedEmail: z.string().nullable(),
  joinedAt: z.string().nullable(),
  suspended: z.boolean(),
  user: z
    .object({
      id: z.string(),
      name: z.string().nullable(),
      email: z.string().nullable(),
      status: z.string().nullable(),
    })
    .nullable(),
});

export const AdminMembersResponseSchema = z.object({
  members: z.array(AdminMemberListItemSchema),
  meta: PaginationMetaSchema,
  filters: z.object({
    search: z.string().optional(),
    status: z.string().optional(),
  }),
});

export const AdminDashboardCurriculumSchema = z.object({
  kpis: z.object({
    templates: z.number().int().nonnegative(),
    units: z.number().int().nonnegative(),
    lessons: z.number().int().nonnegative(),
  }),
  recentTemplates: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      slug: z.string(),
      modelType: z.string(),
      isPublished: z.boolean(),
      updatedAt: z.string(),
    }),
  ),
});

export const AdminDashboardSummarySchema = z.object({
  kpis: z.object({
    organizations: z.number().int().nonnegative(),
    members: z.number().int().nonnegative(),
    pendingInvites: z.number().int().nonnegative(),
    activeGenerationBatches: z.number().int().nonnegative(),
  }),
  // Curriculum block is platform-global content. Present only for global-
  // scope roles (OWNER, ADMIN); null for org-scoped roles
  // (ACCOUNT_MANAGER, SUPPORT) who lack CURRICULUM_VIEW.
  curriculum: AdminDashboardCurriculumSchema.nullable(),
  recentOrganizations: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      createdAt: z.string(),
      membersCount: z.number().int().nonnegative(),
    }),
  ),
  recentInvites: z.array(
    z.object({
      id: z.string(),
      email: z.string(),
      organizationName: z.string(),
      expiresAt: z.string(),
      status: z.enum(["pending", "redeemed", "expired"]),
    }),
  ),
  generationBatches: z.array(
    z.object({
      id: z.string(),
      status: z.enum(["queued", "running", "completed", "failed", "partial"]),
      progressPercent: z.number(),
      totalItems: z.number().int().nonnegative(),
      completedItems: z.number().int().nonnegative(),
      failedItems: z.number().int().nonnegative(),
      updatedAt: z.string(),
    }),
  ),
});

export const AdminStudentOrganizationSchema = z.object({
  id: z.string(),
  name: z.string(),
  suspended: z.boolean(),
  memberStatus: z.string(),
});

export const AdminStudentListItemSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  email: z.string().nullable(),
  status: z.string(),
  organizations: z.array(AdminStudentOrganizationSchema),
  joinedAt: z.string().nullable(),
  lastActive: z.string().nullable(),
  isInvite: z.boolean().optional(),
});

export const AdminStudentsResponseSchema = z.object({
  students: z.array(AdminStudentListItemSchema),
  meta: PaginationMetaSchema,
  filters: z.object({
    search: z.string().optional(),
    organizationId: z.string().optional(),
    status: z.string().optional(),
    sortBy: z.string().optional(),
    sortOrder: z.string().optional(),
  }),
});

export type AdminStudentsResponse = z.infer<typeof AdminStudentsResponseSchema>;

export type AdminDashboardSummary = z.infer<typeof AdminDashboardSummarySchema>;
export type AdminOrganizationsResponse = z.infer<typeof AdminOrganizationsResponseSchema>;
export type AdminOrganizationDetailResponse = z.infer<
  typeof AdminOrganizationDetailResponseSchema
>;
export type AdminInvitesResponse = z.infer<typeof AdminInvitesResponseSchema>;
export type AdminMembersResponse = z.infer<typeof AdminMembersResponseSchema>;

export const AdminWorkSimulationCatalogItemSchema = z.object({
  id: z.string(),
  cluster: z.string(),
  role: z.string(),
  variantIndex: z.number().int(),
  version: z.number().int(),
  name: z.string().nullable(),
  description: z.string().nullable(),
  goal: z.string().nullable(),
  sourceModel: z.string().nullable(),
  generatedAt: z.string().nullable(),
  updatedAt: z.string(),
  visibilityMode: z.enum(["ALL_ORGS", "SELECTED_ORGS"]),
  organizationIds: z.array(z.string()),
  organizationNames: z.array(z.string()),
});

export const AdminWorkSimulationCatalogResponseSchema = z.object({
  items: z.array(AdminWorkSimulationCatalogItemSchema),
  total: z.number().int().nonnegative(),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
});

export const AdminActiveWorkSimulationGenerationBatchSchema = z.object({
  id: z.string(),
  status: z.enum(["queued", "running", "completed", "failed", "partial"]),
  progressPercent: z.number(),
  totalItems: z.number().int().nonnegative(),
  completedItems: z.number().int().nonnegative(),
  failedItems: z.number().int().nonnegative(),
  createdAt: z.string(),
  updatedAt: z.string(),
  startedAt: z.string().nullable(),
});

export const AdminActiveWorkSimulationGenerationBatchesResponseSchema = z.object({
  items: z.array(AdminActiveWorkSimulationGenerationBatchSchema),
});

export type AdminWorkSimulationCatalogResponse = z.infer<
  typeof AdminWorkSimulationCatalogResponseSchema
>;
export type AdminActiveWorkSimulationGenerationBatchesResponse = z.infer<
  typeof AdminActiveWorkSimulationGenerationBatchesResponseSchema
>;

export const AdminListItemSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  email: z.string(),
  role: z.enum(["OWNER", "ADMIN", "CONTENT_MANAGER", "ACCOUNT_MANAGER", "SUPPORT"]),
  status: z.enum(["ACTIVE", "DEACTIVATED"]),
  assignedOrgCount: z.number().int().nonnegative(),
  createdAt: z.string(),
});

export const AdminListResponseSchema = z.object({
  data: z.array(AdminListItemSchema),
});

export const AdminAssignmentSchema = z.object({
  organizationId: z.string(),
  name: z.string(),
  assignedAt: z.string(),
});

export const AdminAssignmentsResponseSchema = z.object({
  data: z.array(AdminAssignmentSchema),
});

export const AuditLogItemSchema = z.object({
  id: z.string(),
  adminId: z.string(),
  organizationId: z.string().nullable(),
  action: z.string(),
  target: z.string().nullable(),
  details: z.record(z.unknown()).nullable(),
  createdAt: z.string(),
  adminLabel: z.string().nullable(),
  targetLabel: z.string().nullable(),
});

export const AuditLogsResponseSchema = z.object({
  data: z.array(AuditLogItemSchema),
  meta: PaginationMetaSchema,
});

export const AdminMeSchema = z.object({
  id: z.string(),
  name: z.string().nullable(),
  email: z.string(),
  role: z.enum(["OWNER", "ADMIN", "CONTENT_MANAGER", "ACCOUNT_MANAGER", "SUPPORT"]),
  status: z.enum(["ACTIVE", "DEACTIVATED"]),
  assignedOrganizationIds: z.array(z.string()),
});

export const AdminMeResponseSchema = z.object({
  data: AdminMeSchema,
});

export type AdminListItem = z.infer<typeof AdminListItemSchema>;
export type AdminListResponse = z.infer<typeof AdminListResponseSchema>;
export type AdminAssignment = z.infer<typeof AdminAssignmentSchema>;
export type AuditLogItem = z.infer<typeof AuditLogItemSchema>;
export type AuditLogsResponse = z.infer<typeof AuditLogsResponseSchema>;
export type AdminMe = z.infer<typeof AdminMeSchema>;
