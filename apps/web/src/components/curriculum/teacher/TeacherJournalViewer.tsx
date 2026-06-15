"use client";

import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import type { TeacherStudentProgress } from "@thorneai/types/curriculum";
import { JournalStudentTab } from "./student-tab/JournalStudentTab";
import { JournalLessonTab } from "./lesson-tab/JournalLessonTab";

interface TeacherJournalViewerProps {
  classId: string;
  students: TeacherStudentProgress[];
}

export function TeacherJournalViewer({
  classId,
  students,
}: TeacherJournalViewerProps) {
  return (
    <Tabs defaultValue="by-student">
      <TabsList>
        <TabsTrigger value="by-student">By Student</TabsTrigger>
        <TabsTrigger value="by-lesson">By Lesson</TabsTrigger>
      </TabsList>
      <TabsContent value="by-student" className="mt-6">
        <JournalStudentTab classId={classId} students={students} />
      </TabsContent>
      <TabsContent value="by-lesson" className="mt-6">
        <JournalLessonTab classId={classId} />
      </TabsContent>
    </Tabs>
  );
}
