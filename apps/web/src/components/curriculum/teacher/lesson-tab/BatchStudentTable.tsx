"use client";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { BatchViewStudentEntry } from "../types";
import { formatRelativeTime } from "../utils";
import { JournalStatusBadge } from "../journal-sheet/JournalStatusBadge";

interface BatchStudentTableProps {
  students: BatchViewStudentEntry[];
  onSelectStudent: (student: BatchViewStudentEntry) => void;
}

export function BatchStudentTable({
  students,
  onSelectStudent,
}: BatchStudentTableProps) {
  if (students.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border p-8 text-center">
        <p className="text-sm text-muted-foreground">
          No student journals found for this lesson.
        </p>
      </div>
    );
  }

  return (
    <div data-sound="off" className="rounded-xl border border-border bg-white shadow-sm">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Student</TableHead>
            <TableHead>Words</TableHead>
            <TableHead>Last Edited</TableHead>
            <TableHead>Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {students.map((student) => (
            <TableRow
              key={student.userId}
              className="cursor-pointer hover:bg-muted/50"
              role="button"
              tabIndex={0}
              onClick={() => onSelectStudent(student)}
              onKeyDown={(event) => {
                if (event.key === "Enter" || event.key === " ") {
                  event.preventDefault();
                  onSelectStudent(student);
                }
              }}
            >
              <TableCell>
                <div>
                  <p className="font-medium">{student.userName}</p>
                  <p className="text-xs text-muted-foreground">
                    {student.userEmail}
                  </p>
                </div>
              </TableCell>
              <TableCell className="tabular-nums">
                {student.wordCount}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {formatRelativeTime(student.lastEdited)}
              </TableCell>
              <TableCell>
                <JournalStatusBadge status={student.status} />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
