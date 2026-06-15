"use client";

import { useCallback, useState } from "react";
import { Plus, School } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { manageTrail } from "@/components/curriculum/manage/staff/staff-breadcrumbs";
import { ClassCard } from "./class-card";
import { ClassUpsertDialog } from "./class-upsert-dialog";
import type { ClassWithDetails } from "@/lib/curriculum/types";

// ---- helpers ----------------------------------------------------------------

function groupByTeacher(
  classes: ClassWithDetails[],
): [string, string, ClassWithDetails[]][] {
  const map = new Map<string, { teacherName: string; classes: ClassWithDetails[] }>();

  for (const cls of classes) {
    if (!map.has(cls.teacherId)) {
      map.set(cls.teacherId, { teacherName: cls.teacherName, classes: [] });
    }
    map.get(cls.teacherId)!.classes.push(cls);
  }

  // Sort groups alphabetically by teacher name
  const sorted = [...map.entries()].sort(([, a], [, b]) =>
    a.teacherName.localeCompare(b.teacherName),
  );

  // Within each group sort by createdAt descending
  for (const [, group] of sorted) {
    group.classes.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }

  return sorted.map(([teacherId, { teacherName, classes: cls }]) => [teacherId, teacherName, cls]);
}

// ---- component --------------------------------------------------------------

interface ClassesPageClientProps {
  isOrgAdmin: boolean;
  initialClasses: ClassWithDetails[];
}

export function ClassesPageClient({
  isOrgAdmin,
  initialClasses,
}: ClassesPageClientProps) {
  const [classes, setClasses] = useState<ClassWithDetails[]>(initialClasses);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<ClassWithDetails | null>(null);

  const fetchClasses = useCallback(async () => {
    setLoading(true);
    setFetchError(false);
    try {
      const res = await fetch("/api/curriculum/classes");
      if (!res.ok) {
        setFetchError(true);
        return;
      }
      const body = await res.json();
      const data: ClassWithDetails[] = body.data ?? [];
      setClasses(data);
    } catch {
      setFetchError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  function openCreate() {
    setEditingClass(null);
    setDialogOpen(true);
  }

  function openEdit(cls: ClassWithDetails) {
    setEditingClass(cls);
    setDialogOpen(true);
  }

  function handleSuccess(updated: ClassWithDetails | null): void {
    if (updated === null) {
      // Create: refetch the list to get the new card with full details
      void fetchClasses();
    } else {
      // Edit: patch the card in place
      setClasses((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c)),
      );
    }
  }

  // ---- render ---------------------------------------------------------------

  return (
    <div className="space-y-6">
      <StaffPageHeader
        breadcrumbs={manageTrail("Classes")}
        title="Classes"
        description={
          isOrgAdmin
            ? "View and manage all classes in your organization."
            : "Create and manage your classes."
        }
        primaryAction={
          <Button sound="swoosh" onClick={openCreate}>
            <Plus className="mr-2 size-4" />
            Create class
          </Button>
        }
      />

      {/* Content */}
      {loading ? (
        <ClassGridSkeleton />
      ) : fetchError ? (
        <ErrorState onRetry={fetchClasses} />
      ) : classes.length === 0 ? (
        <EmptyState onCreateClick={openCreate} />
      ) : isOrgAdmin ? (
        <OrgAdminView classes={classes} onEdit={openEdit} />
      ) : (
        <ClassGrid classes={classes} onEdit={openEdit} />
      )}

      {/* Create / Edit dialog */}
      <ClassUpsertDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editingClass={editingClass}
        onSuccess={handleSuccess}
      />
    </div>
  );
}

// ---- sub-components ---------------------------------------------------------

function ClassGrid({
  classes,
  onEdit,
}: {
  classes: ClassWithDetails[];
  onEdit: (cls: ClassWithDetails) => void;
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {classes.map((cls) => (
        <ClassCard key={cls.id} cls={cls} onEdit={onEdit} />
      ))}
    </div>
  );
}

function OrgAdminView({
  classes,
  onEdit,
}: {
  classes: ClassWithDetails[];
  onEdit: (cls: ClassWithDetails) => void;
}) {
  const groups = groupByTeacher(classes);

  return (
    <div className="space-y-8">
      {groups.map(([teacherId, teacherName, group], idx) => (
        <div key={teacherId}>
          {idx > 0 ? <Separator className="mb-8" /> : null}
          <h3 className="mb-4 text-base font-medium text-foreground">
            {teacherName}&apos;s Classes
          </h3>
          <ClassGrid classes={group} onEdit={onEdit} />
        </div>
      ))}
    </div>
  );
}

function EmptyState({ onCreateClick }: { onCreateClick: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border p-12 text-center">
      <School className="size-10 text-muted-foreground mb-4" />
      <h2 className="text-lg font-semibold text-foreground">No classes yet</h2>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">
        Create your first class to start organizing your students and curricula.
      </p>
      <Button onClick={onCreateClick} className="mt-6">
        <Plus className="mr-2 size-4" />
        Create Class
      </Button>
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border p-12 text-center">
      <p className="text-sm text-muted-foreground">
        Failed to load classes. Please try again.
      </p>
      <Button variant="outline" onClick={onRetry} className="mt-4">
        Retry
      </Button>
    </div>
  );
}

function ClassGridSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {[1, 2, 3].map((i) => (
        <div
          key={i}
          className="h-44 animate-pulse rounded-xl border border-border bg-muted"
        />
      ))}
    </div>
  );
}
