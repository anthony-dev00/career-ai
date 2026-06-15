"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMemo } from "react";
import {
  ArrowLeft,
  BookOpen,
  BriefcaseBusiness,
  Building2,
  ChevronRight,
  LayoutDashboard,
  ScrollText,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";

import { AdminProfileMenu } from "@/components/admin/profile/AdminProfileMenu";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";
import type { AdminPermission } from "@/lib/admin/rbac/types";
import type { AdminRole } from "@thorneai/db";

export type AdminRbacProps = {
  role: AdminRole;
  permissions: AdminPermission[];
  assignedOrganizationIds: string[];
};

type AdminNavLink = {
  id: string;
  label: string;
  href: string;
  icon?: LucideIcon;
};

type AdminNavGroup = {
  id: string;
  label: string;
  icon: LucideIcon;
  basePath: string;
  children: AdminNavLink[];
};

type AdminNavEntry =
  | ({ kind: "link" } & AdminNavLink)
  | ({ kind: "group" } & AdminNavGroup);

function shouldHideAdminChrome(pathname: string) {
  // Auth pages own their entire viewport.
  if (
    pathname === "/admin/login" ||
    pathname === "/admin/signup" ||
    pathname.startsWith("/admin/invite/")
  ) {
    return true;
  }

  // The consolidated curriculum doc viewer + its sub-flows are full-bleed
  // power-user surfaces. The admin sidebar + breadcrumbs would just steal
  // pixels from the editor / diff / tree, so we hand the screen over and
  // rely on the in-page back button.
  if (
    /^\/admin\/curriculum\/docs\/[^/]+(?:\/edit|\/branches\/[^/]+)?$/.test(
      pathname,
    )
  ) {
    return true;
  }

  return false;
}

function toSegmentLabel(segment: string, previous: string | null): string {
  const map: Record<string, string> = {
    dashboard: "Dashboard",
    organizations: "Organizations",
    students: "Students",
    "work-simulations": "Work Simulations",
    curriculum: "Curriculum",
    generate: "Generate",
    versions: "Versions",
    templates: "Templates",
    generations: "Generations",
    new: "New",
    login: "Login",
    signup: "Signup",
    audit: "Audit",
    "audit-logs": "Audit Logs",
  };
  if (map[segment]) return map[segment];
  if (/^c[a-z0-9]{8,}$/i.test(segment)) {
    if (previous === "organizations") return "Organization";
    if (previous === "templates") return "Template";
    if (previous === "generations") return "Batch";
    return "Record";
  }
  return segment
    .replace(/[-_]+/g, " ")
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function buildBreadcrumbs(pathname: string) {
  const segments = pathname.split("/").filter(Boolean).slice(1);
  const crumbs: Array<{ href: string; label: string }> = [
    { href: "/admin/dashboard", label: "Admin" },
  ];
  let current = "/admin";
  for (let i = 0; i < segments.length; i += 1) {
    const segment = segments[i];
    current = `${current}/${segment}`;
    crumbs.push({
      href: current,
      label: toSegmentLabel(segment, i > 0 ? segments[i - 1] ?? null : null),
    });
  }
  return crumbs;
}

export function AdminPanelShell({
  children,
  rbac,
  adminName,
}: {
  children: React.ReactNode;
  rbac: AdminRbacProps;
  adminName: string | null;
}) {
  const canViewSettings = rbac.permissions.includes(PERMISSIONS.ADMIN_VIEW as AdminPermission);
  const canViewOrgs = rbac.permissions.includes(PERMISSIONS.ORG_VIEW as AdminPermission);
  const canViewCurriculum = rbac.permissions.includes(PERMISSIONS.CURRICULUM_VIEW as AdminPermission);
  const canViewSimulations = rbac.permissions.includes(PERMISSIONS.SIMULATION_VIEW as AdminPermission);
  const canViewAudit = rbac.permissions.includes(PERMISSIONS.AUDIT_VIEW as AdminPermission);

  const pathname = usePathname();
  const router = useRouter();

  const hideChrome = shouldHideAdminChrome(pathname);
  const breadcrumbs = useMemo(() => buildBreadcrumbs(pathname), [pathname]);

  const navEntries = useMemo<AdminNavEntry[]>(() => {
    const entries: AdminNavEntry[] = [
      { kind: "link", id: "dashboard", label: "Dashboard", href: "/admin/dashboard", icon: LayoutDashboard },
    ];
    if (canViewOrgs) {
      entries.push({ kind: "link", id: "organizations", label: "Organizations", href: "/admin/organizations", icon: Building2 });
    }
    if (canViewSimulations) {
      entries.push({
        kind: "group",
        id: "work-simulations",
        label: "Work Simulations",
        icon: BriefcaseBusiness,
        basePath: "/admin/work-simulations",
        children: [
          { id: "ws-library", label: "Library", href: "/admin/work-simulations/library" },
          { id: "ws-generate", label: "Generate", href: "/admin/work-simulations/generate" },
          { id: "ws-batches", label: "Batches", href: "/admin/work-simulations/generations" },
        ],
      });
    }
    if (canViewCurriculum) {
      entries.push({ kind: "link", id: "curriculum", label: "Curriculum", href: "/admin/curriculum", icon: BookOpen });
    }
    if (canViewAudit) {
      entries.push({ kind: "link", id: "audit-logs", label: "Audit Logs", href: "/admin/audit-logs", icon: ScrollText });
    }
    if (canViewSettings) {
      entries.push({ kind: "link", id: "settings", label: "Settings", href: "/admin/settings", icon: ShieldCheck });
    }
    return entries;
  }, [canViewOrgs, canViewSimulations, canViewCurriculum, canViewAudit, canViewSettings]);

  const isLinkActive = (href: string) => {
    if (href === pathname) return true;
    if (href === "/admin/dashboard") return false;
    return pathname.startsWith(`${href}/`);
  };

  const goBack = () => {
    if (window.history.length > 1) {
      router.back();
      return;
    }
    router.push("/admin/dashboard");
  };

  if (hideChrome) {
    return <>{children}</>;
  }

  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader>
          <div className="flex flex-col gap-1 px-2 py-1.5 group-data-[collapsible=icon]:hidden">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
              ThorneAI
            </p>
            <p className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <ShieldCheck className="h-5 w-5 text-blue-700" />
              Admin Panel
            </p>
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                {navEntries.map((entry) => {
                  if (entry.kind === "link") {
                    const Icon = entry.icon;
                    const active = isLinkActive(entry.href);
                    return (
                      <SidebarMenuItem key={entry.id}>
                        <SidebarMenuButton asChild isActive={active} tooltip={entry.label}>
                          <Link href={entry.href}>
                            {Icon ? <Icon /> : null}
                            <span>{entry.label}</span>
                          </Link>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  }

                  const GroupIcon = entry.icon;
                  const groupActive = pathname.startsWith(entry.basePath);
                  return (
                    <Collapsible
                      key={entry.id}
                      asChild
                      defaultOpen={groupActive}
                      className="group/collapsible"
                    >
                      <SidebarMenuItem>
                        <CollapsibleTrigger asChild>
                          <SidebarMenuButton tooltip={entry.label} isActive={groupActive}>
                            <GroupIcon />
                            <span>{entry.label}</span>
                            <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                          </SidebarMenuButton>
                        </CollapsibleTrigger>
                        <CollapsibleContent>
                          <SidebarMenuSub>
                            {entry.children.map((child) => {
                              const childActive = isLinkActive(child.href);
                              return (
                                <SidebarMenuSubItem key={child.id}>
                                  <SidebarMenuSubButton asChild isActive={childActive}>
                                    <Link href={child.href}>
                                      <span>{child.label}</span>
                                    </Link>
                                  </SidebarMenuSubButton>
                                </SidebarMenuSubItem>
                              );
                            })}
                          </SidebarMenuSub>
                        </CollapsibleContent>
                      </SidebarMenuItem>
                    </Collapsible>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter>
          <div className="px-2 py-1.5 group-data-[collapsible=icon]:hidden">
            <AdminProfileMenu adminName={adminName} />
          </div>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset>
        <header className="sticky top-0 z-20 flex shrink-0 items-center gap-2 border-b bg-white/95 px-4 py-3 backdrop-blur md:px-6">
          <SidebarTrigger className="-ml-1" />
          <Button variant="ghost" size="icon-sm" onClick={goBack}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <nav className="flex min-w-0 items-center gap-1 overflow-x-auto whitespace-nowrap text-sm text-slate-600">
            {breadcrumbs.map((crumb, index) => {
              const isLast = index === breadcrumbs.length - 1;
              return (
                <span key={`${crumb.href}-${index}`} className="flex min-w-0 items-center gap-1">
                  {index > 0 ? <ChevronRight className="h-3 w-3 text-slate-400" /> : null}
                  {isLast ? (
                    <span className="truncate font-semibold text-slate-900">{crumb.label}</span>
                  ) : (
                    <Link className="truncate hover:text-slate-900 hover:underline" href={crumb.href}>
                      {crumb.label}
                    </Link>
                  )}
                </span>
              );
            })}
          </nav>
        </header>
        <div className="flex-1 px-4 py-5 md:px-6">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
