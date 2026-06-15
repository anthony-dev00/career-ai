/** Milestone status display configurations (label + badge variant) */
export const MILESTONE_STATUS = {
  DONE: { label: "Done", variant: "success" },
  NO_DATE: { label: "No date", variant: "default" },
  OVERDUE: { label: "Overdue", variant: "destructive" },
  DUE_SOON: { label: "Due soon", variant: "warning" },
  ON_TRACK: { label: "On track", variant: "default" },
} as const;

/** Journal completion status display configurations (label + badge variant) */
export const JOURNAL_STATUS = {
  NOT_STARTED: { label: "Not Started", variant: "default" },
  IN_PROGRESS: { label: "In Progress", variant: "secondary" },
  COMPLETED: { label: "Completed", variant: "success" },
} as const;

/** Number of days before a milestone's due date to show the "Due soon" warning */
export const MILESTONE_DUE_SOON_THRESHOLD_DAYS = 3;

/** Progress percentage thresholds for GoalPlan completion */
export const PROGRESS_THRESHOLD = {
  COMPLETE: 100,
  HIGH: 67,
  MEDIUM: 34,
} as const;

/** Badge variants for each progress level */
export const PROGRESS_VARIANT = {
  COMPLETE: "success",
  HIGH: "secondary",
  MEDIUM: "warning",
  LOW: "default",
} as const;
