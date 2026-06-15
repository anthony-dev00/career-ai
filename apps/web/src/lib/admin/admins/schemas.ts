import { z } from "zod";

import { AdminRole, AdminStatus } from "@thorneai/db";

export const inviteAdminSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1),
  role: z.nativeEnum(AdminRole).refine((r) => r !== "OWNER", {
    message: "Cannot invite an OWNER via this endpoint",
  }),
  resend: z.boolean().optional(),
});

export const acceptInviteSchema = z.object({
  token: z.string().length(64, "Invalid invite token."),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be at most 128 characters.")
    .refine((pw) => /[a-zA-Z]/.test(pw), "Password must contain at least one letter.")
    .refine((pw) => /[0-9]/.test(pw), "Password must contain at least one number."),
});

export const changeRoleSchema = z.object({
  role: z.nativeEnum(AdminRole),
});

export const changeStatusSchema = z.object({
  status: z.nativeEnum(AdminStatus),
});

export const updateAssignmentsSchema = z.object({
  organizationIds: z.array(z.string().min(1)),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(1, "Name is required.").max(255),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters.")
    .refine((value) => /\S/.test(value), {
      message: "New password cannot be all whitespace.",
    }),
});
