import { z } from "zod";

export const auditLogQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
    adminId: z.string().optional(),
    action: z.string().optional(),
    organizationId: z.string().optional(),
    startDate: z.string().datetime({ offset: true }).optional(),
    endDate: z.string().datetime({ offset: true }).optional(),
  })
  .refine(
    ({ startDate, endDate }) =>
      !startDate || !endDate || new Date(startDate) <= new Date(endDate),
    { message: "startDate must be before or equal to endDate", path: ["endDate"] },
  );

export type AuditLogQuery = z.infer<typeof auditLogQuerySchema>;
