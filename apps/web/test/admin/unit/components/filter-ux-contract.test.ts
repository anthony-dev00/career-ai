import { describe, expect, it } from "vitest";

import fs from "node:fs";
import path from "node:path";

function readRepoFile(relativePath: string) {
  const directPath = path.resolve(process.cwd(), relativePath);
  if (fs.existsSync(directPath)) {
    return fs.readFileSync(directPath, "utf8");
  }
  return fs.readFileSync(path.resolve(process.cwd(), "..", "..", relativePath), "utf8");
}

describe("admin filter UX contract", () => {
  it("uses visible filter terminology in work simulations page", () => {
    const file = readRepoFile(
      "apps/web/src/components/admin/work-simulations/WorkSimulationsAdminPageClient.tsx",
    );

    expect(file).toContain("Visible Filters");
    expect(file).toContain("Sheet");
    expect(file).toContain("Reset filters");
    expect(file).toContain("Filter options are always visible");
  });

  it("keeps organizations filters visible with desktop and mobile parity", () => {
    const file = readRepoFile(
      "apps/web/src/components/admin/OrganizationsPageClient.tsx",
    );

    expect(file).toContain("Same visible filter groups as desktop");
    expect(file).toContain("Reset filters");
    expect(file).toContain("Search");
  });
});
