import { describe, expect, it } from "vitest";

import {
  inviteMutationInvalidationKeys,
  memberMutationInvalidationKeys,
  organizationMutationInvalidationKeys,
  workSimulationMutationInvalidationKeys,
} from "@/lib/admin/api/invalidation";

describe("admin invalidation map", () => {
  it("includes organization roots and detail for org mutations", () => {
    const keys = organizationMutationInvalidationKeys("org_1");
    expect(keys).toContainEqual(["admin", "organizations"]);
    expect(keys).toContainEqual(["admin", "organizations", "detail", "org_1"]);
    expect(keys).toContainEqual(["admin", "dashboard"]);
  });

  it("includes invites and pending member rows for invite mutations", () => {
    const keys = inviteMutationInvalidationKeys("org_1");
    expect(keys).toContainEqual(["admin", "invites"]);
    expect(keys).toContainEqual([
      "admin",
      "organizations",
      "members",
      "org_1",
      { page: 1, pageSize: 100 },
    ]);
  });

  it("includes dashboard root for member mutations", () => {
    const keys = memberMutationInvalidationKeys("org_1");
    expect(keys).toContainEqual(["admin", "dashboard"]);
  });

  it("scopes work simulation invalidation by template and batch", () => {
    const keys = workSimulationMutationInvalidationKeys({
      templateId: "template_1",
      batchId: "batch_1",
    });
    expect(keys).toContainEqual(["admin", "work-simulations"]);
    expect(keys).toContainEqual([
      "admin",
      "work-simulations",
      "template",
      "template_1",
    ]);
    expect(keys).toContainEqual([
      "admin",
      "work-simulations",
      "generation-batch",
      "batch_1",
    ]);
  });
});
