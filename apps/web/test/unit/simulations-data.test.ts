import { describe, expect, it } from "vitest";
import { CAREER_CLUSTER_ROLES } from "@/types/simulations/data";

describe("work simulation role labels", () => {
  it("uses singular role names for user-facing offerings", () => {
    expect(CAREER_CLUSTER_ROLES["Finance & Accounting"]).toContain(
      "Compliance Officer",
    );
    expect(CAREER_CLUSTER_ROLES["Finance & Accounting"]).not.toContain(
      "Compliance Officers",
    );

    expect(CAREER_CLUSTER_ROLES["Information Technology"]).toContain(
      "Software Developer, Application",
    );
    expect(CAREER_CLUSTER_ROLES["Information Technology"]).not.toContain(
      "Software Developers, Applications",
    );

    expect(CAREER_CLUSTER_ROLES["Healthcare Practitioners & Support"]).toContain(
      "Registered Nurse",
    );
    expect(
      CAREER_CLUSTER_ROLES["Healthcare Practitioners & Support"],
    ).not.toContain("Registered Nurses");
  });
});
