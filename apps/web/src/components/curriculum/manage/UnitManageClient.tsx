"use client";

import { useState } from "react";
import Link from "next/link";
import { Eye, FileDown, Loader2, Pencil } from "lucide-react";
import { toast } from "sonner";
import { playNotification } from "@/lib/sound";

import { Button } from "@/components/ui/button";
import { StaffPageHeader } from "@/components/curriculum/manage/staff/StaffPageHeader";
import { classNestedBreadcrumbs } from "@/components/curriculum/manage/staff/staff-breadcrumbs";

export type UnitManageLessonRow = {
  id: string;
  title: string;
  weekTitle: string;
};

interface UnitManageClientProps {
  classId: string;
  className: string;
  unitId: string;
  unitName: string;
  lessons: UnitManageLessonRow[];
}

/**
 * Teacher unit view: lesson list with edit links and bundled lesson-plan PDF export.
 */
export function UnitManageClient({
  classId,
  className,
  unitId,
  unitName,
  lessons,
}: UnitManageClientProps) {
  const [exporting, setExporting] = useState(false);

  async function exportUnitPdf() {
    setExporting(true);
    try {
      const res = await fetch(
        `/api/curriculum/classes/${classId}/units/${unitId}/export?format=pdf`,
      );
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data?.error ?? "PDF export failed");
      }
      const blob = await res.blob();
      const cd = res.headers.get("Content-Disposition");
      const match = cd?.match(/filename="([^"]+)"/);
      const filename = match?.[1] ?? "unit-lesson-plans.pdf";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      playNotification();
      toast.success("Unit lesson plans PDF downloaded");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "PDF export failed");
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <StaffPageHeader
        breadcrumbs={classNestedBreadcrumbs(classId, className, unitName)}
        title={unitName}
        description="Edit individual lessons or export all lesson plans as one PDF."
        primaryAction={
          <Button
            type="button"
            onClick={() => void exportUnitPdf()}
            disabled={exporting || lessons.length === 0}
          >
            {exporting ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <FileDown className="mr-2 h-4 w-4" />
            )}
            Export all lesson plans (PDF)
          </Button>
        }
      />

      <ul className="rounded-xl border border-border bg-card divide-y divide-border">
        {lessons.length === 0 ? (
          <li className="p-6 text-sm text-muted-foreground text-center">
            No lessons in this unit.
          </li>
        ) : (
          lessons.map((l) => (
            <li
              key={l.id}
              className="flex items-center justify-between gap-3 p-4 hover:bg-muted/40"
            >
              <div className="min-w-0">
                <p className="font-medium text-foreground truncate">{l.title}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{l.weekTitle}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <Button variant="ghost" size="sm" asChild>
                  <Link
                    href={`/curriculum/manage/classes/${classId}/lessons/${l.id}`}
                  >
                    <Eye className="mr-1.5 h-3.5 w-3.5" />
                    View
                  </Link>
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <Link
                    href={`/curriculum/manage/classes/${classId}/lessons/${l.id}/edit`}
                  >
                    <Pencil className="mr-1.5 h-3.5 w-3.5" />
                    Edit
                  </Link>
                </Button>
              </div>
            </li>
          ))
        )}
      </ul>
    </div>
  );
}
