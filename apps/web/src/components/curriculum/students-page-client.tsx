"use client";

import { useState, useMemo, useCallback, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  UserPlus,
  UserMinus,
  Search,
  ArrowUpDown,
  MessageSquareText,
  MoreHorizontal,
  Download,
} from "lucide-react";
import { toast } from "sonner";

import type {
  ClassEnrolledStudent,
  ClassWithDetails,
} from "@/lib/curriculum/types";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { classNestedBreadcrumbs } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";

import type { SortField, SortDir, RemoveTarget } from "./students/types";
import { StatusBadge } from "./students/status-badge";
import { StudentsEmptyState } from "./students/students-empty-state";
import { AddStudentsDialog } from "./students/add-students-dialog";

// ---------------------------------------------------------------------------
// Main component
// ---------------------------------------------------------------------------

interface StudentsPageClientProps {
  classId: string;
  initialClass: ClassWithDetails;
  initialStudents: ClassEnrolledStudent[];
}

function parseSortField(value: string | null): SortField {
  if (value === "email" || value === "enrolledAt") return value;
  return "name";
}

function parseSortDir(value: string | null): SortDir {
  return value === "desc" ? "desc" : "asc";
}

export function StudentsPageClient({
  classId,
  initialClass,
  initialStudents,
}: StudentsPageClientProps) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const qParam = searchParams.get("q") ?? "";
  const sortParam = searchParams.get("sort");
  const dirParam = searchParams.get("dir");

  const [searchInput, setSearchInput] = useState(qParam);
  const [sortField, setSortField] = useState<SortField>(() =>
    parseSortField(sortParam),
  );
  const [sortDir, setSortDir] = useState<SortDir>(() => parseSortDir(dirParam));

  const [addOpen, setAddOpen] = useState(false);
  const [removeTarget, setRemoveTarget] = useState<RemoveTarget | null>(null);

  useEffect(() => {
    setSearchInput(qParam);
  }, [qParam]);

  useEffect(() => {
    setSortField(parseSortField(sortParam));
    setSortDir(parseSortDir(dirParam));
  }, [sortParam, dirParam]);

  useEffect(() => {
    const t = setTimeout(() => {
      const trimmed = searchInput.trim();
      if (trimmed === qParam) return;
      const params = new URLSearchParams(searchParams.toString());
      if (trimmed) params.set("q", trimmed);
      else params.delete("q");
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }, 400);
    return () => clearTimeout(t);
  }, [searchInput, qParam, pathname, router, searchParams]);

  const studentsQuery = useQuery<ClassEnrolledStudent[]>({
    queryKey: ["curriculum", "classes", classId, "students"],
    queryFn: async () => {
      const res = await fetch(`/api/curriculum/classes/${classId}/students`);
      if (!res.ok) throw new Error("Failed to fetch students");
      const json = await res.json();
      return json.data as ClassEnrolledStudent[];
    },
    initialData: initialStudents,
    staleTime: 30_000,
  });

  const students = useMemo(() => studentsQuery.data ?? [], [studentsQuery.data]);

  const enrolledIds = useMemo(
    () =>
      new Set(
        students
          .filter((s) => s.status === "ACTIVE" && s.userId !== null)
          .map((s) => s.userId as string),
      ),
    [students],
  );

  const pendingEmails = useMemo(
    () => new Set(students.filter((s) => s.status === "PENDING").map((s) => s.email.toLowerCase())),
    [students],
  );

  const filtered = useMemo(() => {
    const q = searchInput.toLowerCase().trim();
    const list = q
      ? students.filter(
          (s) =>
            s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q),
        )
      : students;

    return [...list].sort((a, b) => {
      let cmp = 0;
      if (sortField === "name") cmp = a.name.localeCompare(b.name);
      else if (sortField === "email") cmp = a.email.localeCompare(b.email);
      else cmp = new Date(a.enrolledAt).getTime() - new Date(b.enrolledAt).getTime();
      return sortDir === "asc" ? cmp : -cmp;
    });
  }, [students, searchInput, sortField, sortDir]);

  const pushListParams = useCallback(
    (next: { sort?: SortField; dir?: SortDir; q?: string }) => {
      const params = new URLSearchParams(searchParams.toString());
      const sort = next.sort ?? sortField;
      const dir = next.dir ?? sortDir;
      const qVal = next.q !== undefined ? next.q : searchInput.trim();

      params.set("sort", sort);
      params.set("dir", dir);
      if (qVal) params.set("q", qVal);
      else params.delete("q");

      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams, searchInput, sortField, sortDir],
  );

  function toggleSort(field: SortField) {
    if (sortField === field) {
      const nextDir = sortDir === "asc" ? "desc" : "asc";
      setSortDir(nextDir);
      pushListParams({ sort: field, dir: nextDir });
    } else {
      setSortField(field);
      setSortDir("asc");
      pushListParams({ sort: field, dir: "asc" });
    }
  }

  const removeMutation = useMutation({
    mutationFn: async (userId: string) => {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/students/${userId}`,
        { method: "DELETE" },
      );
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error((json as { error?: string }).error ?? "Failed to remove student");
      }
    },
    onSuccess: () => {
      toast.success("Student removed");
      queryClient.invalidateQueries({
        queryKey: ["curriculum", "classes", classId, "students"],
      });
      setRemoveTarget(null);
    },
    onError: (err) => {
      toast.error(err instanceof Error ? err.message : "Failed to remove student");
    },
  });

  const refetchStudents = useCallback(() => {
    queryClient.invalidateQueries({
      queryKey: ["curriculum", "classes", classId, "students"],
    });
  }, [queryClient, classId]);

  const isLoading = studentsQuery.isLoading;

  return (
    <div className="space-y-6">
      <StaffPageHeader
        breadcrumbs={classNestedBreadcrumbs(classId, initialClass.name, "Students")}
        title="Students"
        description={(() => {
          const active = students.filter((s) => s.status === "ACTIVE").length;
          const pending = students.filter((s) => s.status === "PENDING").length;
          const parts = [`${active} enrolled`];
          if (pending > 0) parts.push(`${pending} pending sign-up`);
          parts.push("Search and sort are saved in the URL for sharing.");
          return parts.join(" · ");
        })()}
        primaryAction={
          <Button sound="swoosh" onClick={() => setAddOpen(true)}>
            <UserPlus className="size-4 mr-2" />
            Add students
          </Button>
        }
        secondaryActions={
          <>
            <Button
              variant="outline"
              onClick={() => { window.location.href = `/api/curriculum/classes/${classId}/students/export`; }}
            >
              <Download className="mr-2 size-4" />
              Export CSV
            </Button>
            <Button asChild variant="outline">
              <Link href={`/curriculum/manage/classes/${classId}/plans`}>
                <MessageSquareText className="mr-2 size-4" />
                Plan review
              </Link>
            </Button>
          </>
        }
      />

      {/* Table card */}
      <div className="rounded-xl border border-border bg-card text-card-foreground shadow-sm">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
            <Input
              placeholder="Search by name or email..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              className="pl-9"
              aria-label="Search students"
            />
          </div>
        </div>

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>
                <button
                  onClick={() => toggleSort("name")}
                  className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide hover:text-foreground"
                >
                  Name <ArrowUpDown className="size-3" />
                </button>
              </TableHead>
              <TableHead>
                <button
                  onClick={() => toggleSort("email")}
                  className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide hover:text-foreground"
                >
                  Email <ArrowUpDown className="size-3" />
                </button>
              </TableHead>
              <TableHead>Status</TableHead>
              <TableHead>
                <button
                  onClick={() => toggleSort("enrolledAt")}
                  className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide hover:text-foreground"
                >
                  Enrolled At <ArrowUpDown className="size-3" />
                </button>
              </TableHead>
              <TableHead className="w-[72px] text-right">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading
              ? Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-4 w-32" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-44" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-16 rounded-full" /></TableCell>
                    <TableCell><Skeleton className="h-4 w-24" /></TableCell>
                    <TableCell />
                  </TableRow>
                ))
              : filtered.map((student) => (
                  <TableRow
                    key={
                      student.status === "PENDING"
                        ? `pending:${student.pendingEnrollmentId ?? student.email}`
                        : `user:${student.userId}`
                    }
                  >
                    <TableCell className="font-medium text-foreground">
                      {student.status === "PENDING" ? (
                        <span className="text-muted-foreground italic">Pending sign-up</span>
                      ) : (
                        student.name
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {student.email}
                    </TableCell>
                    <TableCell>
                      <StatusBadge status={student.status} />
                    </TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {new Date(student.enrolledAt).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="text-right">
                      {student.status === "ACTIVE" && student.userId !== null ? (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="size-8"
                              aria-label={`Actions for ${student.name}`}
                            >
                              <MoreHorizontal className="size-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem asChild>
                              <Link
                                href={`/curriculum/manage/classes/${classId}/plans/${student.userId}`}
                              >
                                View plans
                              </Link>
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() =>
                                setRemoveTarget({
                                  userId: student.userId as string,
                                  name: student.name,
                                })
                              }
                            >
                              <UserMinus className="mr-2 size-4" />
                              Remove from class
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      ) : null}
                    </TableCell>
                  </TableRow>
                ))}
          </TableBody>
        </Table>

        {!isLoading && students.length === 0 && (
          <StudentsEmptyState onAdd={() => setAddOpen(true)} />
        )}

        {!isLoading && students.length > 0 && (
          <div className="flex items-center justify-between px-4 py-3 border-t border-border text-xs text-muted-foreground">
            <span>
              Showing {filtered.length} of {students.length} student
              {students.length !== 1 ? "s" : ""}
            </span>
          </div>
        )}
      </div>

      <AddStudentsDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        classId={classId}
        enrolledIds={enrolledIds}
        enrolledEmails={pendingEmails}
        onSuccess={refetchStudents}
      />

      <AlertDialog
        open={removeTarget !== null}
        onOpenChange={(open) => {
          if (!open) setRemoveTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove student?</AlertDialogTitle>
            <AlertDialogDescription>
              Remove {removeTarget?.name} from {initialClass.name}? They&apos;ll lose
              access to this class&apos;s curriculum.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={removeMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={removeMutation.isPending}
              onClick={() => {
                if (removeTarget) removeMutation.mutate(removeTarget.userId);
              }}
            >
              {removeMutation.isPending ? "Removing..." : "Remove"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
