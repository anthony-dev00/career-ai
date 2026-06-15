export type FieldDef = {
  id: string;
  label: string;
  defaultSelected: boolean;
};

export type SectionDef = {
  id: string;
  label: string;
  description: string;
  adminOnly: boolean;
  defaultEnabled: boolean;
  fields: FieldDef[];
};

export const SECTION_DEFS: SectionDef[] = [
  {
    id: "overview",
    label: "Organization Overview",
    description: "KPI summary: students, teachers, classes, completion, at-risk",
    adminOnly: false,
    defaultEnabled: true,
    fields: [
      { id: "totalStudents", label: "Students", defaultSelected: true },
      { id: "totalTeachers", label: "Teachers", defaultSelected: true },
      { id: "totalClasses", label: "Active Classes", defaultSelected: true },
      { id: "avgCompletion", label: "Avg Completion %", defaultSelected: true },
      { id: "atRisk", label: "At-Risk Count", defaultSelected: true },
      { id: "pendingInvites", label: "Pending Invites", defaultSelected: false },
      { id: "completionDonut", label: "Completion Chart", defaultSelected: true },
      { id: "atRiskDonut", label: "At-Risk Chart", defaultSelected: true },
    ],
  },
  {
    id: "classes",
    label: "Class Performance",
    description: "Completion, quiz/test averages, and at-risk count per class",
    adminOnly: false,
    defaultEnabled: true,
    fields: [
      { id: "className", label: "Class Name", defaultSelected: true },
      { id: "teacher", label: "Teacher", defaultSelected: true },
      { id: "students", label: "Student Count", defaultSelected: true },
      { id: "completion", label: "Completion %", defaultSelected: true },
      { id: "quizAvg", label: "Quiz Avg", defaultSelected: true },
      { id: "testAvg", label: "Test Avg", defaultSelected: true },
      { id: "atRisk", label: "At-Risk", defaultSelected: true },
      { id: "chart", label: "Completion Chart", defaultSelected: true },
    ],
  },
  {
    id: "teachers",
    label: "Teacher Performance",
    description: "Avg student completion and class/student counts per teacher",
    adminOnly: true,
    defaultEnabled: true,
    fields: [
      { id: "name", label: "Name", defaultSelected: true },
      { id: "email", label: "Email", defaultSelected: false },
      { id: "classes", label: "Classes", defaultSelected: true },
      { id: "students", label: "Students", defaultSelected: true },
      { id: "avgCompletion", label: "Avg Completion %", defaultSelected: true },
      { id: "chart", label: "Completion Chart", defaultSelected: true },
    ],
  },
  {
    id: "students",
    label: "Student Progress",
    description: "Completion, quiz/test scores, and risk flags per student",
    adminOnly: false,
    defaultEnabled: false,
    fields: [
      { id: "name", label: "Name", defaultSelected: true },
      { id: "email", label: "Email", defaultSelected: false },
      { id: "className", label: "Class", defaultSelected: true },
      { id: "teacher", label: "Teacher", defaultSelected: false },
      { id: "completion", label: "Completion %", defaultSelected: true },
      { id: "quiz", label: "Quiz Avg", defaultSelected: true },
      { id: "test", label: "Test Avg", defaultSelected: false },
      { id: "riskFlags", label: "Risk Flags", defaultSelected: true },
      { id: "lastActive", label: "Last Active", defaultSelected: false },
      { id: "chart", label: "Progress Chart", defaultSelected: true },
    ],
  },
  {
    id: "at-risk",
    label: "At-Risk Students",
    description: "Students below 70% completion or with active risk flags",
    adminOnly: false,
    defaultEnabled: true,
    fields: [
      { id: "name", label: "Name", defaultSelected: true },
      { id: "email", label: "Email", defaultSelected: false },
      { id: "className", label: "Class", defaultSelected: true },
      { id: "teacher", label: "Teacher", defaultSelected: false },
      { id: "completion", label: "Completion %", defaultSelected: true },
      { id: "quiz", label: "Quiz Avg", defaultSelected: true },
      { id: "test", label: "Test Avg", defaultSelected: false },
      { id: "riskFlags", label: "Risk Flags", defaultSelected: true },
      { id: "lastActive", label: "Last Active", defaultSelected: false },
      { id: "chart", label: "Progress Chart", defaultSelected: true },
    ],
  },
  {
    id: "engagement",
    label: "Engagement Metrics",
    description: "Daily active students and tool usage breakdown",
    adminOnly: false,
    defaultEnabled: true,
    fields: [
      { id: "kpis", label: "Summary KPIs", defaultSelected: true },
      { id: "dailyChart", label: "Daily Active Chart", defaultSelected: true },
      { id: "toolChart", label: "Tool Usage Chart", defaultSelected: true },
      { id: "dailyTable", label: "Daily Breakdown Table", defaultSelected: false },
    ],
  },
  {
    id: "credits",
    label: "Credit Usage",
    description: "Credit pool utilization and daily spend",
    adminOnly: true,
    defaultEnabled: true,
    fields: [
      { id: "kpis", label: "Usage KPIs", defaultSelected: true },
      { id: "utilizationDonut", label: "Utilization Chart", defaultSelected: true },
      { id: "dailyChart", label: "Daily Spend Chart", defaultSelected: true },
      { id: "dailyTable", label: "Daily Breakdown Table", defaultSelected: false },
    ],
  },
];
