import type { OrgMemberOption } from "@/lib/curriculum/types";

const ROLE_CLASSES: Record<OrgMemberOption["role"], string> = {
  STUDENT: "bg-blue-100 text-blue-800",
  TEACHER: "bg-purple-100 text-purple-800",
  ORG_ADMIN: "bg-slate-100 text-slate-800",
};

const ROLE_LABELS: Record<OrgMemberOption["role"], string> = {
  STUDENT: "Student",
  TEACHER: "Teacher",
  ORG_ADMIN: "Admin",
};

export function RoleBadge({ role }: { role: OrgMemberOption["role"] }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${ROLE_CLASSES[role]}`}
    >
      {ROLE_LABELS[role]}
    </span>
  );
}