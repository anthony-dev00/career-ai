import type { ClassEnrolledStudent } from "@/lib/curriculum/types";

export function StatusBadge({ status }: { status: ClassEnrolledStudent["status"] }) {
  if (status === "ACTIVE") {
    return (
      <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold bg-emerald-100 text-emerald-800">
        Active
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold bg-amber-100 text-amber-800">
      Pending
    </span>
  );
}
