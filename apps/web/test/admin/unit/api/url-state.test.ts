import { describe, expect, it } from "vitest";

import {
  buildOrganizationListSearchParams,
  buildWorkSimulationCatalogSearchParams,
} from "@/lib/admin/api/url-state";

describe("admin URL state", () => {
  it("serializes organization list params", () => {
    const params = buildOrganizationListSearchParams({
      search: "acme",
      page: 2,
      pageSize: 50,
      sortBy: "name",
      sortDir: "asc",
    });

    expect(params.get("search")).toBe("acme");
    expect(params.get("page")).toBe("2");
    expect(params.get("pageSize")).toBe("50");
    expect(params.get("sortBy")).toBe("name");
    expect(params.get("sortDir")).toBe("asc");
  });

  it("serializes work simulation filters with repeated cluster and role params", () => {
    const params = buildWorkSimulationCatalogSearchParams({
      search: "nurse",
      clusters: ["Health Science", "Human Services"],
      roles: ["Medical Assistant", "Patient Coordinator"],
      page: 1,
      pageSize: 25,
    });

    expect(params.getAll("clusters[]")).toEqual([
      "Health Science",
      "Human Services",
    ]);
    expect(params.getAll("roles[]")).toEqual([
      "Medical Assistant",
      "Patient Coordinator",
    ]);
    expect(params.get("search")).toBe("nurse");
  });
});
