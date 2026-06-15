"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

interface SsoTabNavProps {
  organizationId: string;
  /**
   * Optional override for the SSO section's link base path. Defaults to the
   * workspace-admin path. The org-admin route group passes
   * `/organization/sso` instead.
   */
  linkBasePath?: string;
}

const tabs = [
  { label: "Overview", segment: "" },
  { label: "Providers", segment: "/providers" },
  { label: "Domains", segment: "/domains" },
  { label: "Role Mappings", segment: "/roles" },
  { label: "SCIM", segment: "/scim" },
  { label: "Audit Log", segment: "/audit" },
  { label: "Setup Guides", segment: "/guides" },
] as const;

export function SsoTabNav({ organizationId, linkBasePath }: SsoTabNavProps) {
  const pathname = usePathname();
  const basePath = linkBasePath ?? `/admin/organizations/${organizationId}/sso`;

  return (
    <nav className="flex border-b border-border mb-6">
      {tabs.map((tab) => {
        const href = `${basePath}${tab.segment}`;
        const isActive =
          tab.segment === ""
            ? pathname === basePath || pathname === `${basePath}/`
            : pathname.startsWith(href);

        return (
          <Link
            key={tab.segment}
            href={href}
            className={cn(
              "px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors",
              isActive
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground hover:border-border",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
