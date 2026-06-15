"use client";

import { ArrowLeft } from "lucide-react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { JournalTableRow } from "../types";
import { formatRelativeTime } from "../utils";
import { JournalStatusBadge } from "../journal-sheet/JournalStatusBadge";

interface StudentJournalTableProps {
  studentName: string;
  rows: JournalTableRow[];
  loading: boolean;
  error: string | null;
  onBack: () => void;
  onSelectEntry: (entry: JournalTableRow) => void;
}

export function StudentJournalTable({
  studentName,
  rows,
  loading,
  error,
  onBack,
  onSelectEntry,
}: StudentJournalTableProps) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="sm" onClick={onBack}>
          <ArrowLeft className="mr-1 h-4 w-4" />
          All Students
        </Button>
        <span className="text-sm text-muted-foreground">/</span>
        <span className="text-sm font-medium">{studentName}</span>
      </div>

      {loading && (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-12 w-full rounded-lg" />
          ))}
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-dashed border-border p-8 text-center">
          <p className="text-sm text-muted-foreground">{error}</p>
        </div>
      )}

      {!loading && !error && rows.length === 0 && (
        <div className="rounded-lg border border-dashed border-border p-8 text-center">
          <p className="text-sm text-muted-foreground">
            No journal entries found for this student.
          </p>
        </div>
      )}

      {!loading && !error && rows.length > 0 && (
        <div data-sound="off" className="rounded-xl border border-border bg-white shadow-sm">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Lesson</TableHead>
                <TableHead>Words</TableHead>
                <TableHead>Last Edited</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow
                  key={row.lessonId}
                  className="cursor-pointer hover:bg-muted/50"
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectEntry(row)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      onSelectEntry(row);
                    }
                  }}
                >
                  <TableCell className="font-medium">
                    {row.lessonTitle}
                  </TableCell>
                  <TableCell className="tabular-nums">
                    {row.wordCount}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatRelativeTime(row.lastEdited)}
                  </TableCell>
                  <TableCell>
                    <JournalStatusBadge status={row.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
