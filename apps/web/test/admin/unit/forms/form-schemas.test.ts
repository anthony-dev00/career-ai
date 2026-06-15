import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

import { adminAuthSchema } from "@/components/admin/AdminAuthCard";
import { organizationFormSchema } from "@/components/admin/OrganizationForm";

function readRepoFile(relativePath: string) {
  const directPath = path.resolve(process.cwd(), relativePath);
  if (fs.existsSync(directPath)) {
    return fs.readFileSync(directPath, "utf8");
  }
  return fs.readFileSync(path.resolve(process.cwd(), "..", "..", relativePath), "utf8");
}

describe("admin form schemas", () => {
  it("validates admin auth payload", () => {
    const parsed = adminAuthSchema.parse({
      name: "Admin",
      email: "admin@example.com",
      password: "password123",
    });

    expect(parsed.email).toBe("admin@example.com");
  });

  it("rejects negative token budgets", () => {
    expect(() =>
      organizationFormSchema.parse({
        name: "Acme",
        tokensMonthly: -1,
        tokenStartDate: new Date(),
        tokenEndDate: null,
      }),
    ).toThrow();
  });

  it("keeps accessible invalid state attributes in migrated forms", () => {
    const files = [
      "apps/web/src/components/admin/AdminAuthCard.tsx",
      "apps/web/src/components/admin/OrganizationForm.tsx",
      "apps/web/src/components/admin/work-simulations/TemplateVisibilityEditor.tsx",
    ];

    files.forEach((file) => {
      const source = readRepoFile(file);
      expect(source).toContain("data-invalid");
      expect(source).toContain("aria-invalid");
    });
  });
});
