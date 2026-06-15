"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams, usePathname } from "next/navigation";
import {
  useReactTable,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  flexRender,
  type ColumnDef,
  type SortingState,
  type RowSelectionState,
  type PaginationState,
} from "@tanstack/react-table";
import {
  UserPlus,
  MoreHorizontal,
  Mail,
  Shield,
  GraduationCap,
  ArrowUpDown,
  ArrowRight,
  Search,
  Users,
  Copy,
  Ban,
  ShieldCheck,
  UserMinus,
  CheckCircle2,
  X,
  Clock,
} from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { playError } from "@/lib/sound";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Switch } from "@/components/ui/switch";
import { RemoveConfirmDialog } from "./RemoveConfirmDialog";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { manageTrail } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { STAFF_MANAGE_BASE } from "@/components/curriculum/manage/staff/staff-nav";
import {
  Pagination,
  PaginationActions,
  PaginationButton,
  PaginationInfo,
} from "@/components/ui/pagination";

// ─── Types ────────────────────────────────────────────────────────────────────

export type MemberRow = {
  id: string;
  userId: string | null;
  email: string;
  name: string | null;
  role: "STUDENT" | "TEACHER" | "ORG_ADMIN";
  status: "ACTIVE" | "INVITED";
  joinedAt: string | null;
  progressPercent: number | null;
  suspended: boolean;
  enrollmentCount?: number;
  /// Per-org IDD flag. Only ever true for STUDENT rows; null for non-students
  /// so the cell renders blank rather than a meaningless "no" badge.
  isIDD?: boolean;
  /// Token for pending invites — used to construct a copy-able signup URL.
  inviteToken?: string;
  /// Expiry timestamp for pending invites — used to show days remaining.
  inviteExpiresAt?: string | null;
};

interface MembersClientProps {
  members: MemberRow[];
  currentUserRole: "TEACHER" | "ORG_ADMIN";
  currentUserId: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function RoleBadge({ role }: { role: MemberRow["role"] }) {
  if (role === "ORG_ADMIN") {
    return (
      <Badge className="bg-primary/10 text-primary font-medium hover:bg-primary/10 gap-1">
        <Shield className="h-3 w-3" />
        Org Admin
      </Badge>
    );
  }
  if (role === "TEACHER") {
    return (
      <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 gap-1">
        <GraduationCap className="h-3 w-3" />
        Teacher
      </Badge>
    );
  }
  return (
    <Badge variant="secondary" className="gap-1 text-muted-foreground">
      <Users className="h-3 w-3" />
      Student
    </Badge>
  );
}

function ExpiryLabel({ expiresAt }: { expiresAt?: string | null }) {
  if (!expiresAt) return null;
  const daysLeft = Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 86_400_000);
  if (daysLeft <= 0) {
    return (
      <span className="text-xs text-destructive flex items-center gap-0.5">
        <Clock className="h-3 w-3" />
        Expired
      </span>
    );
  }
  return (
    <span className={`text-xs flex items-center gap-0.5 ${daysLeft <= 3 ? "text-amber-600" : "text-muted-foreground"}`}>
      <Clock className="h-3 w-3" />
      {daysLeft}d left
    </span>
  );
}

function StatusBadge({
  status,
  suspended,
  expiresAt,
}: {
  status: MemberRow["status"];
  suspended: boolean;
  expiresAt?: string | null;
}) {
  if (suspended) {
    return <Badge variant="warning">Suspended</Badge>;
  }
  if (status === "INVITED") {
    return (
      <div className="flex items-center gap-1.5">
        <Badge variant="outline" className="text-muted-foreground">
          Invited
        </Badge>
        <ExpiryLabel expiresAt={expiresAt} />
      </div>
    );
  }
  return (
    <Badge className="bg-emerald-100 text-emerald-700 hover:bg-emerald-100">
      Active
    </Badge>
  );
}

function ProgressCell({ percent }: { percent: number | null }) {
  if (percent === null) {
    return <span className="text-muted-foreground text-sm">—</span>;
  }
  return (
    <div className="flex items-center gap-2 min-w-[80px]">
      <div className="flex-1 bg-muted rounded-full h-1.5 overflow-hidden">
        <div
          className="h-full bg-primary rounded-full transition-all"
          style={{ width: `${percent}%` }}
        />
      </div>
      <span className="text-sm tabular-nums text-muted-foreground w-8">
        {percent}%
      </span>
    </div>
  );
}

function formatDate(iso: string | null) {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

// ─── Skeleton ─────────────────────────────────────────────────────────────────

export function MembersTableSkeleton() {
  return (
    <div className="space-y-2">
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className="flex gap-4 items-center px-4 py-3 rounded-lg bg-muted/40 animate-pulse"
        >
          <div className="h-4 w-32 bg-muted rounded" />
          <div className="h-4 w-40 bg-muted rounded" />
          <div className="h-5 w-20 bg-muted rounded-full" />
          <div className="h-5 w-16 bg-muted rounded-full" />
          <div className="h-4 w-24 bg-muted rounded" />
          <div className="h-2 w-20 bg-muted rounded-full ml-auto" />
        </div>
      ))}
    </div>
  );
}

// ─── Empty State ──────────────────────────────────────────────────────────────

function EmptyState() {
  return (
    <div className="flex flex-col items-center justify-center py-24 gap-5 text-center px-6">
      <div className="relative w-24 h-24 flex items-center justify-center">
        <div className="absolute inset-0 rounded-full bg-primary/8" />
        <div className="absolute inset-3 rounded-full bg-primary/12" />
        <Users className="h-10 w-10 text-primary relative z-10" />
        <div className="absolute -top-1 -right-1 w-7 h-7 bg-primary/10 rounded-full border border-background flex items-center justify-center shadow-sm">
          <UserPlus className="h-3.5 w-3.5 text-primary" />
        </div>
      </div>
      <div className="space-y-1.5">
        <p className="font-semibold text-foreground text-base">No members yet</p>
        <p className="text-sm text-muted-foreground max-w-xs leading-relaxed">
          Invite your first teacher or student to get started with your organization.
        </p>
      </div>
      <Button asChild className="gap-2 mt-1">
        <Link href={`${STAFF_MANAGE_BASE}/members/invite`}>
          <UserPlus className="h-4 w-4" />
          Invite Member
        </Link>
      </Button>
    </div>
  );
}

// ─── IDD Toggle Cell ──────────────────────────────────────────────────────────

function IddToggleCell({
  memberId,
  isIDD,
  onToggle,
}: {
  memberId: string;
  isIDD: boolean;
  onToggle: (id: string, val: boolean) => Promise<void>;
}) {
  const [glowing, setGlowing] = React.useState(false);

  function handleChange(checked: boolean) {
    onToggle(memberId, checked);
    if (checked) {
      setGlowing(true);
      setTimeout(() => setGlowing(false), 350);
    }
  }

  return (
    <label className="flex items-center gap-1.5 cursor-pointer select-none">
      <Switch
        checked={isIDD}
        onCheckedChange={handleChange}
        aria-label="IDD status"
        className={
          glowing
            ? "shadow-[0_0_0_5px_hsl(var(--primary)/0.25)] scale-105 transition-[box-shadow,transform,background-color,border-color] duration-300 ease-out"
            : "transition-[box-shadow,transform,background-color,border-color] duration-300 ease-out"
        }
      />
      <span className={`text-xs font-medium transition-colors duration-200 ${isIDD ? "text-violet-700" : "text-muted-foreground"}`}>
        IDD
      </span>
    </label>
  );
}

// ─── Row Actions ──────────────────────────────────────────────────────────────

interface RowActionsProps {
  member: MemberRow;
  isOrgAdmin: boolean;
  currentUserRole: "TEACHER" | "ORG_ADMIN";
  currentUserId: string;
  onRoleChange: (memberId: string, role: MemberRow["role"]) => Promise<void>;
  onResend: (email: string, role: MemberRow["role"]) => Promise<void>;
  onSuspend: (member: MemberRow) => void;
  onRemove: (member: MemberRow) => void;
}

function RowActions({
  member,
  isOrgAdmin,
  currentUserRole,
  currentUserId,
  onRoleChange,
  onResend,
  onSuspend,
  onRemove,
}: RowActionsProps) {
  function handleCopyInviteLink() {
    const url = `${window.location.origin}/auth/invite/${member.inviteToken}`;
    navigator.clipboard.writeText(url).then(() => {
      toast.success("Invite link copied to clipboard");
    }).catch(() => {
      toast.error("Failed to copy link");
    });
  }
  const [loading, setLoading] = React.useState(false);

  const isSelf = member.userId === currentUserId;
  const isTargetOrgAdmin = member.role === "ORG_ADMIN";
  const canSuspendOrRemove = isOrgAdmin && !isSelf && !isTargetOrgAdmin;

  async function handleRoleChange(role: MemberRow["role"]) {
    setLoading(true);
    try {
      await onRoleChange(member.id, role);
    } finally {
      setLoading(false);
    }
  }

  const hasAnyAction =
    member.status === "INVITED" ||
    isOrgAdmin ||
    canSuspendOrRemove;

  if (!hasAnyAction) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8"
          disabled={loading}
        >
          <MoreHorizontal className="h-4 w-4" />
          <span className="sr-only">Open menu</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Actions</DropdownMenuLabel>

        {member.status === "INVITED" &&
          (currentUserRole === "ORG_ADMIN" || member.role === "STUDENT") && (
          <DropdownMenuItem
            onClick={() => onResend(member.email, member.role)}
            className="gap-2"
          >
            <Mail className="h-4 w-4" />
            Resend Invite
          </DropdownMenuItem>
        )}

        {member.status === "INVITED" && member.inviteToken && (
          <DropdownMenuItem onClick={handleCopyInviteLink} className="gap-2">
            <Copy className="h-4 w-4" />
            Copy Invite Link
          </DropdownMenuItem>
        )}

        {isOrgAdmin && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuLabel className="text-xs text-muted-foreground font-normal">
              Change Role
            </DropdownMenuLabel>
            {(["STUDENT", "TEACHER", "ORG_ADMIN"] as const)
              .filter((r) => r !== member.role)
              .map((r) => (
                <DropdownMenuItem
                  key={r}
                  onClick={() => handleRoleChange(r)}
                  className="gap-2"
                >
                  {r === "ORG_ADMIN" && <Shield className="h-4 w-4" />}
                  {r === "TEACHER" && <GraduationCap className="h-4 w-4" />}
                  {r === "STUDENT" && <Users className="h-4 w-4" />}
                  Make{" "}
                  {r === "ORG_ADMIN"
                    ? "Org Admin"
                    : r === "TEACHER"
                      ? "Teacher"
                      : "Student"}
                </DropdownMenuItem>
              ))}
          </>
        )}

        {canSuspendOrRemove &&
          (member.status === "ACTIVE" || member.status === "INVITED") && (
            <>
              <DropdownMenuSeparator />
              {member.status === "ACTIVE" && (
                <DropdownMenuItem
                  onClick={() => onSuspend(member)}
                  className="gap-2"
                >
                  {member.suspended ? (
                    <>
                      <ShieldCheck className="h-4 w-4 text-emerald-600" />
                      <span>Unsuspend Member</span>
                    </>
                  ) : (
                    <>
                      <Ban className="h-4 w-4 text-amber-600" />
                      <span>Suspend Member</span>
                    </>
                  )}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem
                onClick={() => onRemove(member)}
                className="gap-2 text-destructive focus:text-destructive"
              >
                <UserMinus className="h-4 w-4" />
                Remove Member
              </DropdownMenuItem>
            </>
          )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

// ─── Main Component ───────────────────────────────────────────────────────────

const VALID_ROLE_FILTERS = new Set(["STUDENT", "TEACHER", "ORG_ADMIN"]);

const MEMBER_SORT_IDS = new Set([
  "name",
  "email",
  "role",
  "status",
  "joinedAt",
  "progressPercent",
]);

type RoleFilter = "ALL" | MemberRow["role"];

export function MembersClient({
  members: initialMembers,
  currentUserRole,
  currentUserId,
}: MembersClientProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const [members, setMembers] = React.useState<MemberRow[]>(initialMembers);

  // router.refresh() in App Router re-runs the server component and updates
  // props, but never re-initialises useState. Sync local state whenever the
  // server sends a fresh member list (e.g. after a successful bulk invite).
  React.useEffect(() => {
    setMembers(initialMembers);
  }, [initialMembers]);

  const qParam = searchParams.get("q") ?? "";
  const sortParam = searchParams.get("sort");
  const orderParam = searchParams.get("order");
  const tabParam = searchParams.get("tab");
  const invitedParam = searchParams.get("invited") ?? "";

  const pageParam = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
  const VALID_SIZES = new Set([10, 25, 50, 100]);
  const sizeParam = VALID_SIZES.has(parseInt(searchParams.get("size") ?? "10", 10))
    ? parseInt(searchParams.get("size") ?? "10", 10)
    : 10;

  // Highlighted rows from ?invited= — cleared after 5 seconds
  const highlightedEmails = React.useMemo(
    () => new Set(invitedParam.split(",").filter(Boolean).map((e) => decodeURIComponent(e).toLowerCase())),
    [invitedParam],
  );

  React.useEffect(() => {
    if (!invitedParam) return;
    const t = setTimeout(() => {
      const params = new URLSearchParams(searchParams.toString());
      params.delete("invited");
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }, 5000);
    return () => clearTimeout(t);
  }, [invitedParam, pathname, router, searchParams]);

  const initialSorting = React.useMemo((): SortingState => {
    if (!sortParam || !MEMBER_SORT_IDS.has(sortParam)) return [];
    return [{ id: sortParam, desc: orderParam === "desc" }];
  }, [sortParam, orderParam]);

  const [sorting, setSorting] = React.useState<SortingState>(initialSorting);
  const [searchInput, setSearchInput] = React.useState(qParam);
  const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({});
  const [pagination, setPagination] = React.useState<PaginationState>({
    pageIndex: pageParam - 1,
    pageSize: sizeParam,
  });

  // Sync pagination from URL (e.g. browser back/forward)
  React.useEffect(() => {
    setPagination({ pageIndex: pageParam - 1, pageSize: sizeParam });
  }, [pageParam, sizeParam]);

  // Reset row selection when switching tabs
  React.useEffect(() => {
    setRowSelection({});
  }, [tabParam]);

  React.useEffect(() => {
    setSearchInput(qParam);
  }, [qParam]);

  React.useEffect(() => {
    setSorting(initialSorting);
  }, [initialSorting]);

  React.useEffect(() => {
    const t = setTimeout(() => {
      const trimmed = searchInput.trim();
      if (trimmed === qParam) return;
      const params = new URLSearchParams(searchParams.toString());
      if (trimmed) params.set("q", trimmed);
      else params.delete("q");
      params.delete("page");
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }, 400);
    return () => clearTimeout(t);
  }, [searchInput, qParam, pathname, router, searchParams]);

  const handleSortingChange = React.useCallback(
    (updater: SortingState | ((old: SortingState) => SortingState)) => {
      setSorting((prev) => {
        const next = typeof updater === "function" ? updater(prev) : updater;
        const params = new URLSearchParams(searchParams.toString());
        const row = next[0];
        if (row) {
          params.set("sort", row.id);
          params.set("order", row.desc ? "desc" : "asc");
        } else {
          params.delete("sort");
          params.delete("order");
        }
        const qs = params.toString();
        router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
        return next;
      });
    },
    [pathname, router, searchParams],
  );

  const isOrgAdmin = currentUserRole === "ORG_ADMIN";

  // Read role filter from URL
  const roleParam = searchParams.get("role")?.toUpperCase() ?? "";
  const activeRoleFilter: RoleFilter = VALID_ROLE_FILTERS.has(roleParam)
    ? (roleParam as MemberRow["role"])
    : "ALL";

  // Role counts for tab badges — scoped to pending invites when on that tab
  const roleCounts = React.useMemo(() => {
    const base = tabParam === "pending" ? members.filter((m) => m.status === "INVITED") : members;
    const counts = { ALL: base.length, STUDENT: 0, TEACHER: 0, ORG_ADMIN: 0 };
    for (const m of base) counts[m.role]++;
    return counts;
  }, [members, tabParam]);

  const statusCounts = React.useMemo(() => ({
    all: members.filter((m) => m.status === "ACTIVE").length,
    pending: members.filter((m) => m.status === "INVITED").length,
  }), [members]);

  const activeStatusTab = tabParam === "pending" ? "pending" : "all";

  function handleStatusTabChange(tab: "all" | "pending") {
    const params = new URLSearchParams(searchParams.toString());
    if (tab === "pending") params.set("tab", "pending");
    else params.delete("tab");
    params.delete("page");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  function handleRoleFilterChange(filter: RoleFilter) {
    const params = new URLSearchParams(searchParams.toString());
    if (filter === "ALL") {
      params.delete("role");
    } else {
      params.set("role", filter);
    }
    params.delete("page");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  }

  // Ref so we can read prev pagination state without it being a useCallback dep
  const paginationRef = React.useRef(pagination);
  paginationRef.current = pagination;

  const handlePaginationChange = React.useCallback(
    (updater: PaginationState | ((old: PaginationState) => PaginationState)) => {
      const prev = paginationRef.current;
      const next = typeof updater === "function" ? updater(prev) : updater;
      setPagination(next);
      // router.replace must NOT be called inside a setState updater — TanStack
      // calls onPaginationChange during its own render (autoResetPageIndex),
      // which would trigger "setState during render" if we used a functional update.
      const params = new URLSearchParams(searchParams.toString());
      if (next.pageIndex === 0) params.delete("page");
      else params.set("page", String(next.pageIndex + 1));
      if (next.pageSize === 10) params.delete("size");
      else params.set("size", String(next.pageSize));
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  async function handleIddToggle(memberId: string, isIDD: boolean) {
    try {
      const res = await fetch(
        `/api/curriculum/manage/members/${memberId}/idd`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isIDD }),
        },
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to update IDD status");
        return;
      }
      setMembers((prev) =>
        prev.map((m) => (m.id === memberId ? { ...m, isIDD } : m)),
      );
      toast.success(isIDD ? "Marked as IDD" : "IDD status removed");
    } catch {
      toast.error("Something went wrong");
    }
  }

  async function handleRoleChange(memberId: string, role: MemberRow["role"]) {
    try {
      const res = await fetch(
        `/api/curriculum/manage/members/${memberId}/role`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role }),
        }
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to update role");
        return;
      }
      setMembers((prev) =>
        prev.map((m) => (m.id === memberId ? { ...m, role } : m))
      );
      toast.success("Role updated");
    } catch {
      toast.error("Something went wrong");
    }
  }

  async function handleResend(email: string, role: MemberRow["role"]) {
    try {
      const res = await fetch("/api/curriculum/manage/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role }),
      });
      if (!res.ok) {
        const data = await res.json();
        toast.error(data.error ?? "Failed to resend invite");
        return;
      }
      toast.success(`Invite resent to ${email}`);
    } catch {
      toast.error("Failed to resend invite");
    }
  }

  const [removeTarget, setRemoveTarget] = React.useState<MemberRow | null>(null);
  const [removeLoading, setRemoveLoading] = React.useState(false);
  const [suspendLoading, setSuspendLoading] = React.useState(false);

  async function handleSuspend(member: MemberRow) {
    if (suspendLoading) return;
    setSuspendLoading(true);
    try {
      const res = await fetch(`/api/curriculum/manage/members/${member.id}/suspend`, { method: "PATCH" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to update suspension");
        return;
      }
      toast.success(data.data.suspended ? `${member.name ?? member.email} suspended` : `${member.name ?? member.email} unsuspended`);
      router.refresh();
    } catch {
      toast.error("Something went wrong");
    } finally {
      setSuspendLoading(false);
    }
  }

  async function handleRemoveConfirm() {
    if (!removeTarget) return;
    setRemoveLoading(true);
    try {
      const res = await fetch(`/api/curriculum/manage/members/${removeTarget.id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to remove member");
        return;
      }
      playError();
      toast.success(`${removeTarget.name ?? removeTarget.email} removed`);
      setRemoveTarget(null);
      router.refresh();
    } catch {
      toast.error("Something went wrong");
    } finally {
      setRemoveLoading(false);
    }
  }

  // ─── Bulk resend ────────────────────────────────────────────────────────────

  const [bulkResendLoading, setBulkResendLoading] = React.useState(false);

  async function handleBulkResend(selectedRows: MemberRow[]) {
    if (selectedRows.length === 0) return;
    setBulkResendLoading(true);
    let successCount = 0;
    for (const m of selectedRows) {
      try {
        const res = await fetch("/api/curriculum/manage/invite", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: m.email, role: m.role }),
        });
        if (res.ok) successCount++;
      } catch {}
    }
    setBulkResendLoading(false);
    if (successCount > 0) {
      toast.success(`${successCount} invite${successCount !== 1 ? "s" : ""} resent`);
    }
    setRowSelection({});
  }

  // ─── Quick invite popover ────────────────────────────────────────────────────

  const [quickInviteOpen, setQuickInviteOpen] = React.useState(false);
  const [quickEmail, setQuickEmail] = React.useState("");
  const [quickRole, setQuickRole] = React.useState<"STUDENT" | "TEACHER" | "ORG_ADMIN">("STUDENT");
  const [quickLoading, setQuickLoading] = React.useState(false);
  const [quickSentEmail, setQuickSentEmail] = React.useState<string | null>(null);

  async function handleQuickInvite() {
    const trimmed = quickEmail.trim();
    if (!trimmed) return;
    setQuickLoading(true);
    try {
      const res = await fetch("/api/curriculum/manage/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed, role: isOrgAdmin ? quickRole : "STUDENT" }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to send invite");
        return;
      }
      setQuickSentEmail(trimmed);
      setQuickEmail("");
      setQuickRole("STUDENT");
      toast.success(`Invite sent to ${trimmed}`);
    } catch {
      toast.error("Something went wrong");
    } finally {
      setQuickLoading(false);
    }
  }

  // Client-side filter: tab (pending), role from URL + text search on name/email
  const filteredMembers = React.useMemo(() => {
    let result = members;

    // Pending invites tab — show only INVITED rows
    if (tabParam === "pending") {
      result = result.filter((m) => m.status === "INVITED");
    }

    // Role filter
    if (activeRoleFilter !== "ALL") {
      result = result.filter((m) => m.role === activeRoleFilter);
    }

    // Text search
    const q = searchInput.trim().toLowerCase();
    if (q) {
      result = result.filter(
        (m) =>
          m.name?.toLowerCase().includes(q) ||
          m.email.toLowerCase().includes(q),
      );
    }

    return result;
  }, [members, activeRoleFilter, searchInput, tabParam]);

  const columns: ColumnDef<MemberRow>[] = [
    {
      id: "select",
      header: ({ table }) => {
        const invitedRows = table.getRowModel().rows.filter((r) => r.original.status === "INVITED");
        if (invitedRows.length === 0) return null;
        const allSelected = invitedRows.every((r) => r.getIsSelected());
        const someSelected = invitedRows.some((r) => r.getIsSelected());
        return (
          <div className="w-4">
            <Checkbox
              checked={allSelected ? true : someSelected ? "indeterminate" : false}
              onCheckedChange={(checked) => invitedRows.forEach((r) => r.toggleSelected(!!checked))}
              aria-label="Select all invited"
            />
          </div>
        );
      },
      cell: ({ row }) => (
        <div className="w-4">
          {row.original.status === "INVITED" && (
            <Checkbox
              checked={row.getIsSelected()}
              onCheckedChange={(checked) => row.toggleSelected(!!checked)}
              aria-label="Select row"
            />
          )}
        </div>
      ),
      enableSorting: false,
    },
    {
      accessorKey: "name",
      header: ({ column }) => (
        <Button
          variant="ghost"
          size="sm"
          className="-ml-3 h-8"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
        >
          Name
          <ArrowUpDown className="ml-1 h-3 w-3" />
        </Button>
      ),
      cell: ({ row }) => (
        <p className="font-medium text-sm whitespace-nowrap">
          {row.original.name ?? (
            <span className="text-muted-foreground italic font-normal">No name</span>
          )}
        </p>
      ),
    },
    {
      accessorKey: "email",
      header: ({ column }) => (
        <Button
          variant="ghost"
          size="sm"
          className="-ml-3 h-8"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
        >
          Email
          <ArrowUpDown className="ml-1 h-3 w-3" />
        </Button>
      ),
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground whitespace-nowrap">
          {row.original.email}
        </span>
      ),
    },
    {
      accessorKey: "role",
      header: "Role",
      cell: ({ row }) => <RoleBadge role={row.original.role} />,
    },
    {
      id: "idd",
      header: "IDD",
      enableSorting: false,
      cell: ({ row }) => {
        if (row.original.role !== "STUDENT") {
          return <span className="text-muted-foreground/50 text-sm select-none">—</span>;
        }
        if (isOrgAdmin) {
          return (
            <IddToggleCell
              memberId={row.original.id}
              isIDD={row.original.isIDD ?? false}
              onToggle={handleIddToggle}
            />
          );
        }
        return row.original.isIDD ? (
          <Badge variant="secondary" className="bg-violet-100 text-violet-800 hover:bg-violet-100">
            IDD
          </Badge>
        ) : (
          <span className="text-muted-foreground/50 text-sm select-none">—</span>
        );
      },
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <StatusBadge
          status={row.original.status}
          suspended={row.original.suspended}
          expiresAt={row.original.inviteExpiresAt}
        />
      ),
    },
    {
      accessorKey: "joinedAt",
      header: ({ column }) => (
        <Button
          variant="ghost"
          size="sm"
          className="-ml-3 h-8"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
        >
          Joined
          <ArrowUpDown className="ml-1 h-3 w-3" />
        </Button>
      ),
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground whitespace-nowrap">
          {formatDate(row.original.joinedAt)}
        </span>
      ),
      sortingFn: (a, b) => {
        const da = a.original.joinedAt ? new Date(a.original.joinedAt).getTime() : 0;
        const db = b.original.joinedAt ? new Date(b.original.joinedAt).getTime() : 0;
        return da - db;
      },
    },
    {
      accessorKey: "progressPercent",
      header: ({ column }) => (
        <Button
          variant="ghost"
          size="sm"
          className="-ml-3 h-8"
          onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
        >
          Progress
          <ArrowUpDown className="ml-1 h-3 w-3" />
        </Button>
      ),
      cell: ({ row }) => <ProgressCell percent={row.original.progressPercent} />,
      sortingFn: (a, b) =>
        (a.original.progressPercent ?? -1) - (b.original.progressPercent ?? -1),
    },
    {
      id: "actions",
      header: "",
      enableSorting: false,
      cell: ({ row }) => (
        <RowActions
          member={row.original}
          isOrgAdmin={isOrgAdmin}
          currentUserRole={currentUserRole}
          currentUserId={currentUserId}
          onRoleChange={handleRoleChange}
          onResend={handleResend}
          onSuspend={handleSuspend}
          onRemove={(m) => setRemoveTarget(m)}
        />
      ),
    },
  ];

  const table = useReactTable({
    data: filteredMembers,
    columns,
    getRowId: (row) => row.id,
    state: { sorting, rowSelection, pagination },
    onSortingChange: handleSortingChange,
    onRowSelectionChange: setRowSelection,
    onPaginationChange: handlePaginationChange,
    autoResetPageIndex: false,
    enableRowSelection: (row) => row.original.status === "INVITED",
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
  });

  const selectedInvitedRows = table.getSelectedRowModel().rows.map((r) => r.original);
  const selectedCount = selectedInvitedRows.length;

  return (
    <div className="space-y-6">
      <StaffPageHeader
        breadcrumbs={manageTrail("Members")}
        title="Members"
        description={`${filteredMembers.length} member${filteredMembers.length !== 1 ? "s" : ""}${
          activeRoleFilter !== "ALL"
            ? ` · filtered by ${
                activeRoleFilter === "ORG_ADMIN"
                  ? "Admins"
                  : activeRoleFilter === "TEACHER"
                    ? "Teachers"
                    : "Students"
              }`
            : ""
        }`}
        primaryAction={
          <Popover
            open={quickInviteOpen}
            onOpenChange={(o) => {
              setQuickInviteOpen(o);
              if (!o) { setQuickSentEmail(null); setQuickEmail(""); setQuickRole("STUDENT"); }
            }}
          >
            <PopoverTrigger asChild>
              <Button className="gap-2 shrink-0">
                <UserPlus className="h-4 w-4" />
                {isOrgAdmin ? "Invite member" : "Invite student"}
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-72 p-4" align="end">
              {quickSentEmail ? (
                <div className="space-y-3">
                  <p className="text-sm font-medium text-emerald-600 flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4" />
                    Invited!
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {quickSentEmail} will receive an invitation email.
                  </p>
                  <div className="flex gap-2 flex-wrap">
                    <Button size="sm" variant="outline" onClick={() => setQuickSentEmail(null)}>
                      Invite another
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      asChild
                      onClick={() => setQuickInviteOpen(false)}
                    >
                      <Link href={`${STAFF_MANAGE_BASE}/members?tab=pending&invited=${encodeURIComponent(quickSentEmail)}`}>
                        View pending →
                      </Link>
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <p className="text-sm font-semibold">Quick invite</p>
                  <Input
                    type="email"
                    placeholder="jane@school.edu"
                    value={quickEmail}
                    onChange={(e) => setQuickEmail(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && handleQuickInvite()}
                    disabled={quickLoading}
                    className="h-8 text-sm"
                    autoFocus
                  />
                  {isOrgAdmin && (
                    <Select
                      value={quickRole}
                      onValueChange={(v) => setQuickRole(v as typeof quickRole)}
                      disabled={quickLoading}
                    >
                      <SelectTrigger className="h-8 text-sm">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="STUDENT">Student</SelectItem>
                        <SelectItem value="TEACHER">Teacher</SelectItem>
                        <SelectItem value="ORG_ADMIN">Org Admin</SelectItem>
                      </SelectContent>
                    </Select>
                  )}
                  <div className="flex items-center justify-between pt-1">
                    <Button
                      size="sm"
                      onClick={handleQuickInvite}
                      disabled={quickLoading || !quickEmail.trim()}
                      className="gap-1.5"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      {quickLoading ? "Sending…" : "Send"}
                    </Button>
                    <Link
                      href={`${STAFF_MANAGE_BASE}/members/invite`}
                      onClick={() => setQuickInviteOpen(false)}
                      className="inline-flex items-center gap-1 text-xs text-muted-foreground border border-border rounded-md px-2 py-1 transition-colors hover:border-primary/50 hover:text-primary"
                    >
                      More options
                      <ArrowRight className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              )}
            </PopoverContent>
          </Popover>
        }
        secondaryActions={
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              window.location.href = "/api/curriculum/manage/members/export";
            }}
          >
            Export CSV
          </Button>
        }
      />

      {/* Status + role filter tabs + search */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          {/* Members / Pending Invites toggle */}
          <div className="flex gap-1 rounded-lg border border-border bg-muted/40 p-1">
            {(["all", "pending"] as const).map((v) => (
              <button
                key={v}
                onClick={() => handleStatusTabChange(v)}
                aria-pressed={activeStatusTab === v}
                className={`relative rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                  activeStatusTab === v
                    ? "text-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {activeStatusTab === v && (
                  <motion.span
                    layoutId="status-tab-pill"
                    className="absolute inset-0 rounded-md bg-background shadow-sm"
                    transition={{ type: "spring", stiffness: 400, damping: 30 }}
                  />
                )}
                <span className="relative z-10">{v === "all" ? "Members" : "Pending"}</span>
                <span className={`relative z-10 ml-1.5 text-xs tabular-nums rounded px-1 ${activeStatusTab === v ? "bg-primary/15 text-primary font-medium" : "text-muted-foreground/60"}`}>
                  {statusCounts[v]}
                </span>
              </button>
            ))}
          </div>

          <div
            role="group"
            aria-label="Filter members by role"
            className="flex gap-1 rounded-lg border border-border bg-muted/40 p-1"
          >
          {(
            [
              { key: "ALL", label: "All" },
              { key: "STUDENT", label: "Students" },
              { key: "TEACHER", label: "Teachers" },
              { key: "ORG_ADMIN", label: "Admins" },
            ] as const
          ).map(({ key, label }) => (
            <button
              key={key}
              onClick={() => handleRoleFilterChange(key)}
              aria-pressed={activeRoleFilter === key}
              className={`relative rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                activeRoleFilter === key
                  ? "text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {activeRoleFilter === key && (
                <motion.span
                  layoutId="role-tab-pill"
                  className="absolute inset-0 rounded-md bg-background shadow-sm"
                  transition={{ type: "spring", stiffness: 400, damping: 30 }}
                />
              )}
              <span className="relative z-10">{label}</span>
              <span
                className={`relative z-10 ml-1.5 text-xs tabular-nums rounded px-1 ${
                  activeRoleFilter === key
                    ? "bg-primary/15 text-primary font-medium"
                    : "text-muted-foreground/60"
                }`}
              >
                {roleCounts[key]}
              </span>
            </button>
          ))}
          </div>
        </div>

        <div className="relative max-w-sm flex-1 sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name or email…"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className={`pl-9 ${searchInput ? "pr-8" : ""}`}
            aria-label="Search members"
          />
          {searchInput && (
            <button
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              onClick={() => setSearchInput("")}
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div data-sound="off" className="rounded-xl border border-border bg-white shadow-sm overflow-hidden">
        {members.length === 0 ? (
          <EmptyState />
        ) : (
          <Table>
            <TableHeader>
              {table.getHeaderGroups().map((hg) => (
                <TableRow
                  key={hg.id}
                  className="bg-muted/40 hover:bg-muted/40"
                >
                  {hg.headers.map((header) => (
                    <TableHead
                      key={header.id}
                      className="text-xs font-medium text-muted-foreground"
                    >
                      {header.isPlaceholder
                        ? null
                        : flexRender(
                            header.column.columnDef.header,
                            header.getContext()
                          )}
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={columns.length}
                    className="h-24 text-center text-muted-foreground text-sm"
                  >
                    No members match your search.
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((row) => (
                  <TableRow
                    key={row.id}
                    className={
                      highlightedEmails.has(row.original.email.toLowerCase())
                        ? "bg-emerald-50 hover:bg-emerald-50"
                        : row.original.suspended
                          ? "bg-warning/10 hover:bg-warning/20"
                          : "hover:bg-muted/20"
                    }
                  >
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id}>
                        {flexRender(
                          cell.column.columnDef.cell,
                          cell.getContext()
                        )}
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        )}

        {/* Pagination bar — always shown when there are members */}
        {members.length > 0 && (
          <Pagination className="border-t border-border px-4 py-3">
            <PaginationInfo>
              Showing{" "}
              {table.getState().pagination.pageIndex * pagination.pageSize + 1}–
              {Math.min(
                (table.getState().pagination.pageIndex + 1) * pagination.pageSize,
                filteredMembers.length,
              )}{" "}
              of {filteredMembers.length}
            </PaginationInfo>

            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="hidden sm:inline">Rows per page</span>
                <Select
                  value={String(pagination.pageSize)}
                  onValueChange={(v) =>
                    handlePaginationChange({ pageIndex: 0, pageSize: Number(v) })
                  }
                >
                  <SelectTrigger className="h-7 w-16 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[10, 25, 50, 100].map((n) => (
                      <SelectItem key={n} value={String(n)}>{n}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <PaginationActions>
                <PaginationButton
                  onClick={() => table.previousPage()}
                  disabled={!table.getCanPreviousPage()}
                >
                  ← Prev
                </PaginationButton>
                <span className="text-xs text-muted-foreground tabular-nums px-1">
                  {table.getState().pagination.pageIndex + 1} / {table.getPageCount()}
                </span>
                <PaginationButton
                  onClick={() => table.nextPage()}
                  disabled={!table.getCanNextPage()}
                >
                  Next →
                </PaginationButton>
              </PaginationActions>
            </div>
          </Pagination>
        )}
      </div>

      {/* Remove Confirm Dialog */}
      <RemoveConfirmDialog
        member={removeTarget}
        open={removeTarget !== null}
        onOpenChange={(open) => { if (!open) setRemoveTarget(null); }}
        onConfirm={handleRemoveConfirm}
        loading={removeLoading}
      />

      {/* Bulk resend floating toolbar */}
      {selectedCount > 0 && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 rounded-full border border-border bg-background shadow-lg px-5 py-2.5 text-sm">
          <span className="font-medium tabular-nums">
            {selectedCount} invite{selectedCount !== 1 ? "s" : ""} selected
          </span>
          <div className="h-4 w-px bg-border" />
          <Button
            size="sm"
            variant="ghost"
            onClick={() => handleBulkResend(selectedInvitedRows)}
            disabled={bulkResendLoading}
            className="gap-1.5 h-7 rounded-full"
          >
            <Mail className="h-3.5 w-3.5" />
            {bulkResendLoading ? "Resending…" : "Resend All"}
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setRowSelection({})}
            className="h-7 w-7 p-0 rounded-full text-muted-foreground"
            aria-label="Clear selection"
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      )}
    </div>
  );
}
