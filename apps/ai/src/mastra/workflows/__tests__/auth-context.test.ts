/**
 * Auth-context (tenant-scoping) tests for Mastra workflow inputs.
 *
 * Background
 * ----------
 * apps/ai is currently invoked from apps/web's API routes via internal HTTP.
 * The workflows themselves don't verify JWTs — they trust the userId and
 * organizationId fields the caller passes in `inputData`. That makes the
 * input schemas the de facto auth-context contract: if userId is missing,
 * downstream steps would silently no-op or worse, attribute work to nobody.
 *
 * These tests assert that the input schemas reject calls missing the
 * tenant-scoping fields, so a regression in the schema (or a caller passing
 * the wrong shape) fails fast at the workflow entry point rather than after
 * a partial run.
 *
 * IMPORTANT: This test file is intentionally pure-schema. We do NOT spin up
 * a Mastra runtime — the workflows here use Inngest steps, which would
 * require a full event-bus harness. Validating the shared zod schemas
 * gives us the same coverage of the auth-context boundary at near-zero cost.
 */
import { describe, it, expect } from "vitest";
import { cvWorkflowInputSchema } from "@thorneai/types/cv/schemas";
import { WorkSimulationGenerationStartSchema } from "@thorneai/types/simulations/workflow";

describe("CV workflow auth context (cvWorkflowInputSchema)", () => {
  const valid = {
    sessionId: "sess_1",
    fileKey: "uploads/cv.pdf",
    organizationId: "org_1",
    userId: "user_1",
  };

  it("accepts a fully-populated tenant-scoped input", () => {
    const result = cvWorkflowInputSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it("rejects when userId is missing", () => {
    const { userId, ...rest } = valid;
    const result = cvWorkflowInputSchema.safeParse(rest);
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i: { path: (string | number)[] }) => i.path.join("."));
      expect(paths).toContain("userId");
    }
  });

  it("rejects when organizationId is missing", () => {
    const { organizationId, ...rest } = valid;
    const result = cvWorkflowInputSchema.safeParse(rest);
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i: { path: (string | number)[] }) => i.path.join("."));
      expect(paths).toContain("organizationId");
    }
  });

  it("rejects when both userId and organizationId are missing", () => {
    const onlySession = { sessionId: "sess_1", fileKey: "uploads/cv.pdf" };
    const result = cvWorkflowInputSchema.safeParse(onlySession);
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i: { path: (string | number)[] }) => i.path.join("."));
      expect(paths).toEqual(expect.arrayContaining(["userId", "organizationId"]));
    }
  });

  it("rejects when userId is the wrong type (number)", () => {
    const result = cvWorkflowInputSchema.safeParse({
      ...valid,
      userId: 123 as unknown as string,
    });
    expect(result.success).toBe(false);
  });

  it("preserves userId and organizationId in parsed output (no scrubbing)", () => {
    const parsed = cvWorkflowInputSchema.parse(valid);
    expect(parsed.userId).toBe("user_1");
    expect(parsed.organizationId).toBe("org_1");
  });
});

describe("Work-simulation generation start auth context", () => {
  // Minimum trigger fields — the schema also superRefines based on
  // target/visibilityScope, so we exercise both branches.
  const baseTenantInput = {
    target: "READY_MADE_TEMPLATE" as const,
    visibilityScope: "TENANT" as const,
    ownershipScope: "TENANT" as const,
    role: "Software Engineer",
    cluster: "Information Technology",
    organizationId: "org_1",
    // userId optional for TENANT scope
  };

  it("accepts TENANT scope when organizationId is present", () => {
    const result = WorkSimulationGenerationStartSchema.safeParse(baseTenantInput);
    if (!result.success) {
      // Surface the issues so we know exactly which field tripped — the
      // bare assertion below would otherwise just say "false != true".
      // eslint-disable-next-line no-console
      console.log("issues:", result.error.issues);
    }
    expect(result.success).toBe(true);
  });

  it("rejects TENANT scope when organizationId is missing", () => {
    const { organizationId, ...rest } = baseTenantInput;
    const result = WorkSimulationGenerationStartSchema.safeParse(rest);
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i: { path: (string | number)[] }) => i.path.join("."));
      expect(paths).toContain("organizationId");
    }
  });

  it("rejects INDIVIDUAL visibility scope when userId is missing", () => {
    // ownershipScope only allows GLOBAL|TENANT (per the enum), but
    // visibilityScope=INDIVIDUAL is what triggers the userId requirement
    // in the superRefine path.
    const result = WorkSimulationGenerationStartSchema.safeParse({
      ...baseTenantInput,
      visibilityScope: "INDIVIDUAL",
      ownershipScope: "TENANT",
      // No userId provided
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i: { path: (string | number)[] }) => i.path.join("."));
      expect(paths).toContain("userId");
    }
  });
});
