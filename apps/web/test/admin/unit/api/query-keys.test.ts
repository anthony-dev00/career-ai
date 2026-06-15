import { describe, expect, it } from "vitest";

import { adminQueryKeys } from "@/lib/admin/api/query-keys";

describe("adminQueryKeys", () => {
  it("builds deterministic organization list keys", () => {
    const key = adminQueryKeys.organizations.list({
      search: "acme",
      page: 1,
      pageSize: 20,
      sortBy: "createdAt",
      sortDir: "desc",
    });

    expect(key[0]).toBe("admin");
    expect(key[1]).toBe("organizations");
    expect(key[2]).toBe("list");
    expect(key[3]).toMatchObject({
      search: "acme",
      page: 1,
      pageSize: 20,
      sortBy: "createdAt",
      sortDir: "desc",
    });
  });

  it("scopes generation batch keys by batch id", () => {
    const first = adminQueryKeys.workSimulations.generationBatch("batch-a");
    const second = adminQueryKeys.workSimulations.generationBatch("batch-b");

    expect(first).not.toEqual(second);
  });
});
