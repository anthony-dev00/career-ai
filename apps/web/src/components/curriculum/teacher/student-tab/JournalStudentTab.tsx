"use client";

import { useState, useCallback, useRef } from "react";
import type { TeacherStudentProgress } from "@thorneai/types/curriculum";
import type { JournalTableRow } from "../types";
import { toJournalTableRow } from "../utils";
import { fetchStudentWorkspace } from "../api";
import { StudentListTable } from "./StudentListTable";
import { StudentJournalTable } from "./StudentJournalTable";
import { JournalDetailSheet } from "../journal-sheet/JournalDetailSheet";

interface JournalStudentTabProps {
  classId: string;
  students: TeacherStudentProgress[];
}

export function JournalStudentTab({
  classId,
  students,
}: JournalStudentTabProps) {
  const [selectedStudent, setSelectedStudent] = useState<{
    userId: string;
    userName: string;
  } | null>(null);
  const [journalRows, setJournalRows] = useState<JournalTableRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sheetEntry, setSheetEntry] = useState<JournalTableRow | null>(null);
  const latestRequestRef = useRef(0);

  const handleSelectStudent = useCallback(
    async (userId: string, userName: string) => {
      const requestId = ++latestRequestRef.current;
      setSelectedStudent({ userId, userName });
      setSheetEntry(null);
      setLoading(true);
      setError(null);
      setJournalRows([]);

      try {
        const entries = await fetchStudentWorkspace(classId, userId);
        if (requestId !== latestRequestRef.current) return;
        setJournalRows(entries.map(toJournalTableRow));
      } catch {
        if (requestId !== latestRequestRef.current) return;
        setError(
          "Unable to load student workspaces. Please try again.",
        );
      } finally {
        if (requestId === latestRequestRef.current) {
          setLoading(false);
        }
      }
    },
    [classId],
  );

  const handleBack = useCallback(() => {
    setSelectedStudent(null);
    setJournalRows([]);
    setError(null);
  }, []);

  if (selectedStudent) {
    return (
      <>
        <StudentJournalTable
          studentName={selectedStudent.userName}
          rows={journalRows}
          loading={loading}
          error={error}
          onBack={handleBack}
          onSelectEntry={setSheetEntry}
        />
        <JournalDetailSheet
          open={sheetEntry !== null}
          onOpenChange={(open) => !open && setSheetEntry(null)}
          studentName={selectedStudent.userName}
          entry={sheetEntry}
        />
      </>
    );
  }

  return (
    <StudentListTable
      students={students}
      onSelectStudent={handleSelectStudent}
    />
  );
}
