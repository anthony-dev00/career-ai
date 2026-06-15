"use client";

import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { ChevronUp, KeyRound, LogOut, User } from "lucide-react";

import { adminApi } from "@/lib/admin/api/client";
import { adminQueryKeys } from "@/lib/admin/api/query-keys";
import { useAdminRbac } from "@/components/admin/providers/AdminRbacProvider";
import { ROLE_BADGE_COLORS, ROLE_LABELS } from "@/components/admin/settings/constants";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

import { AdminProfileDialog } from "./AdminProfileDialog";
import { AdminPasswordDialog } from "./AdminPasswordDialog";
import type { AdminProfileMenuProps } from "./types";

export function AdminProfileMenu({ adminName: initialAdminName, compact = false }: AdminProfileMenuProps) {
  const triggerId = useId();
  const rbac = useAdminRbac();
  // Null guard — see AdminRbacProvider.useAdminRbac() jsdoc. This sits
  // inside AdminPanelShell which only mounts when rbac exists, so this
  // path is rare, but client/server race conditions can still trigger.
  const role = rbac?.role ?? null;
  const router = useRouter();
  const [profileOpen, setProfileOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const { data } = useQuery({
    queryKey: adminQueryKeys.me,
    queryFn: () => adminApi.adminMe(),
    staleTime: 1000 * 60 * 5,
    // Suppress request during rbac-null race; avoids spurious 401.
    enabled: rbac !== null,
  });

  const displayName = data?.data.name ?? initialAdminName ?? "Admin";

  const handleSignOut = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);
    try {
      await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
        cache: "no-store",
      });
    } catch {
    } finally {
      router.replace("/admin/login");
      router.refresh();
      setIsSigningOut(false);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          {compact ? (
            <button
              id={triggerId}
              type="button"
              className="flex items-center gap-1.5 rounded-md border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <User className="h-4 w-4" />
              <span className="max-w-[120px] truncate font-medium">{displayName}</span>
              <ChevronUp className="h-3.5 w-3.5 text-slate-400" />
            </button>
          ) : (
            <button
              id={triggerId}
              type="button"
              aria-label="Open profile menu"
              className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <div className="min-w-0 flex-1 text-left">
                <p className="truncate font-medium text-slate-900">{displayName}</p>
              </div>
              <Badge className={cn("shrink-0 border-0", ROLE_BADGE_COLORS[role as keyof typeof ROLE_BADGE_COLORS])}>
                {ROLE_LABELS[role as keyof typeof ROLE_LABELS] ?? role}
              </Badge>
              <ChevronUp className="h-3.5 w-3.5 shrink-0 text-slate-400" />
            </button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-48">
          <DropdownMenuItem onClick={() => setProfileOpen(true)}>
            <User className="mr-2 h-4 w-4" />
            Profile
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setPasswordOpen(true)}>
            <KeyRound className="mr-2 h-4 w-4" />
            Change Password
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => void handleSignOut()}
            disabled={isSigningOut}
            className="text-red-600 focus:text-red-600"
          >
            <LogOut className="mr-2 h-4 w-4" />
            {isSigningOut ? "Signing out…" : "Sign Out"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <AdminProfileDialog
        open={profileOpen}
        onOpenChange={setProfileOpen}
        currentName={data?.data.name ?? initialAdminName}
      />
      <AdminPasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />
    </>
  );
}
