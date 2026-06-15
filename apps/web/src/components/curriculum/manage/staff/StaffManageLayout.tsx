import type { ReactNode } from "react";
import { StaffShell } from "./StaffShell";
import type { TeacherClassSummary } from "@/lib/curriculum/types";

export interface StaffManageLayoutProps {
  role: "ORG_ADMIN" | "TEACHER";
  children: ReactNode;
  initialClasses?: TeacherClassSummary[];
}

export function StaffManageLayout({ role, children, initialClasses }: StaffManageLayoutProps) {
  return <StaffShell role={role} initialClasses={initialClasses}>{children}</StaffShell>;
}
