"use client";

import { Building2, Check, ChevronsUpDown, Loader2 } from "lucide-react";

import { useOrganizations } from "@/components/providers/organizations-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

function RoleBadge({ role }: { role: string | null }) {
  if (role === "ORG_ADMIN") {
    return (
      <Badge className="ml-1 bg-primary text-primary-foreground text-[10px] px-1.5 py-0 h-4 hover:bg-primary">
        Admin
      </Badge>
    );
  }
  if (role === "TEACHER") {
    return (
      <Badge
        variant="outline"
        className="ml-1 text-[10px] px-1.5 py-0 h-4 text-white border-white/40"
      >
        Teacher
      </Badge>
    );
  }
  return null;
}

export function OrganizationSwitcher() {
  const { organizations, activeOrganizationId, loading, switching, switchOrganization } =
    useOrganizations();
  const active =
    organizations.find((org) => org.id === activeOrganizationId) ?? organizations[0];
  const hasMultiple = organizations.length > 1;

  const trigger = (
    <Button
      variant="ghost"
      className="w-full justify-start gap-2 px-2 text-sm font-medium text-white hover:text-white hover:bg-white/10"
      disabled={loading || switching}
    >
      {switching ? (
        <Loader2 className="h-4 w-4 animate-spin" />
      ) : (
        <Building2 className="h-4 w-4" />
      )}
      <span className="truncate flex-1 text-left">
        {active?.name ?? "Organization"}
      </span>
      <RoleBadge role={active?.membershipRole ?? null} />
      {hasMultiple && <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />}
    </Button>
  );

  // Single-org users get a static display — no menu to open.
  if (!hasMultiple) {
    return trigger;
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel className="text-xs text-muted-foreground">
          Switch organization
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {organizations.map((org) => {
          const isActive = org.id === activeOrganizationId;
          return (
            <DropdownMenuItem
              key={org.id}
              disabled={switching}
              onSelect={(event) => {
                event.preventDefault();
                if (!isActive) void switchOrganization(org.id);
              }}
              className={cn("flex items-center gap-2", isActive && "bg-accent/60")}
            >
              <Building2 className="h-4 w-4 text-muted-foreground" />
              <span className="flex-1 truncate">{org.name}</span>
              <RoleBadgeSubtle role={org.membershipRole} />
              {isActive && <Check className="h-4 w-4 text-primary" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function RoleBadgeSubtle({ role }: { role: string | null }) {
  if (role === "ORG_ADMIN") {
    return <span className="text-[10px] text-muted-foreground">Admin</span>;
  }
  if (role === "TEACHER") {
    return <span className="text-[10px] text-muted-foreground">Teacher</span>;
  }
  return null;
}
