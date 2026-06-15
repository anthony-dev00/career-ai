import type { ReactNode } from "react";
import { CurriculumTabsNav } from "@/components/admin/curriculum/CurriculumTabsNav";

/**
 * Adds the "Curriculum Management" page header + All/Generate tab nav
 * only for the list + generate routes. Sibling routes outside this
 * group (e.g. /admin/curriculum/docs/[docId]) are full-bleed and own
 * their entire viewport — no chrome leaks across the route boundary.
 */
export default function CurriculumChromedLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <div className="w-full space-y-4 px-6 py-5">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">
          Curriculum Management
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Generate lesson content, manage versions, and configure assessments.
        </p>
      </div>
      <CurriculumTabsNav />
      {children}
    </div>
  );
}
