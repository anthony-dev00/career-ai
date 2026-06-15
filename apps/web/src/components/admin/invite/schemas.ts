import { z } from "zod";

export const acceptInviteFormSchema = z.object({
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be at most 128 characters.")
    .refine((pw) => /[a-zA-Z]/.test(pw), "Password must contain at least one letter.")
    .refine((pw) => /[0-9]/.test(pw), "Password must contain at least one number."),
  confirm: z.string(),
});
