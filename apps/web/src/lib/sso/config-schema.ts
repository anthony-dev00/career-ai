import { z } from "zod";

const providerSchema = z.enum([
  "GOOGLE_OIDC",
  "MICROSOFT_OIDC",
  "OKTA_OIDC",
  "GENERIC_SAML",
  "CLEVER",
  "CLASSLINK",
]);

const protocolSchema = z.enum(["OIDC", "SAML"]);
const roleSchema = z.enum(["STUDENT", "TEACHER", "ORG_ADMIN"]);

/** URL that must be HTTPS (blocks javascript:, data:, http: schemes). */
const httpsUrl = z.string().url().refine(
  (u) => u.startsWith("https://"),
  { message: "URL must use HTTPS" },
);

const createShape = {
  provider: providerSchema,
  protocol: protocolSchema,
  clientId: z.string().min(1).optional(),
  clientSecret: z.string().optional(),
  issuerUrl: httpsUrl.optional(),
  idpEntityId: z.string().optional(),
  idpSsoUrl: httpsUrl.optional(),
  idpSloUrl: httpsUrl.optional(),
  idpMetadataUrl: httpsUrl.optional(),
  provisioningMode: z.enum(["AUTO_PROVISION", "INVITE_REQUIRED"]),
  passwordFallback: z.boolean().optional(),
  defaultRole: roleSchema.optional(),
  sessionTtlHours: z.number().int().positive().optional(),
  enforceSSO: z.boolean().optional(),
  enabled: z.boolean().optional(),
};

const updateShape = {
  provider: providerSchema,
  protocol: protocolSchema,
  clientId: z.string().min(1),
  clientSecret: z.string(),
  issuerUrl: httpsUrl,
  idpEntityId: z.string(),
  idpSsoUrl: httpsUrl,
  idpSloUrl: httpsUrl,
  idpMetadataUrl: httpsUrl,
  provisioningMode: z.enum(["AUTO_PROVISION", "INVITE_REQUIRED"]),
  passwordFallback: z.boolean(),
  defaultRole: roleSchema,
  sessionTtlHours: z.number().int().positive(),
  enforceSSO: z.boolean(),
  enabled: z.boolean(),
};

type OidcConfigInput = {
  protocol?: z.infer<typeof protocolSchema>;
  clientId?: string | null;
  issuerUrl?: string | null;
};

function requireOidcFields(data: OidcConfigInput, ctx: z.RefinementCtx) {
  if (data.protocol === "OIDC" && !data.clientId) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["clientId"],
      message:
        "clientId is required for OIDC providers (used for logout token aud verification)",
    });
  }
  if (data.protocol === "OIDC" && !data.issuerUrl) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["issuerUrl"],
      message: "issuerUrl is required for OIDC providers",
    });
  }
}

export const createSsoConfigSchema = z.object(createShape).superRefine(requireOidcFields);

export const adminCreateSsoConfigSchema = z
  .object({
    organizationId: z.string().min(1),
    ...createShape,
  })
  .superRefine(requireOidcFields);

export const updateSsoConfigSchema = z.object(updateShape).partial();

export function validateMergedOidcFields(
  existing: OidcConfigInput,
  updates: OidcConfigInput,
) {
  const protocol = updates.protocol ?? existing.protocol;
  const clientId =
    updates.clientId !== undefined ? updates.clientId : existing.clientId;
  const issuerUrl =
    updates.issuerUrl !== undefined ? updates.issuerUrl : existing.issuerUrl;

  if (protocol === "OIDC" && !clientId) {
    return "clientId is required for OIDC providers (used for logout token aud verification).";
  }
  if (protocol === "OIDC" && !issuerUrl) {
    return "issuerUrl is required for OIDC providers.";
  }
  return null;
}
