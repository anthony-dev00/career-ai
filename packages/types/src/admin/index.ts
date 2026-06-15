import { z } from "zod";

export const ReportSelectorModeSchema = z.enum([
  "first",
  "last",
  "middle",
  "nth",
  "date",
  "window",
]);
export type ReportSelectorMode = z.infer<typeof ReportSelectorModeSchema>;

export const ReportSnapshotSelectorSchema = z.object({
  mode: ReportSelectorModeSchema.default("first"),
  index: z.coerce.number().int().min(0).optional(),
  from: z.enum(["start", "end"]).optional(),
  date: z.string().optional(),
  windowStart: z.string().optional(),
  windowEnd: z.string().optional(),
  reducer: z.enum(["avg", "median", "best", "latest"]).optional(),
});
export type ReportSnapshotSelector = z.infer<
  typeof ReportSnapshotSelectorSchema
>;

export const StudentReportModuleSchema = z.enum([
  "cv",
  "speech",
  "simulation",
  "interview",
]);
export type StudentReportModule = z.infer<typeof StudentReportModuleSchema>;

export const StudentReportFiltersSchema = z.object({
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  runLimit: z.coerce.number().int().min(1).max(500).default(10),
  includeAllRuns: z.coerce.boolean().default(false),
  baselineSelector: ReportSnapshotSelectorSchema.default({
    mode: "first",
  }),
  currentSelector: ReportSnapshotSelectorSchema.default({
    mode: "last",
  }),
  moduleScope: z
    .enum(["all", "cv", "speech", "simulation", "interview"])
    .default("all"),
});
export type StudentReportFilters = z.infer<typeof StudentReportFiltersSchema>;

export const StudentMetricUnitSchema = z.enum([
  "score",
  "percent",
  "rate_per_min",
  "count",
  "unknown",
]);
export type StudentMetricUnit = z.infer<typeof StudentMetricUnitSchema>;

export const StudentMetricPolaritySchema = z.enum([
  "higher_better",
  "lower_better",
]);
export type StudentMetricPolarity = z.infer<typeof StudentMetricPolaritySchema>;

export const StudentMetricChangeLabelSchema = z.enum([
  "Improved",
  "Declined",
  "No material change",
  "Insufficient data",
]);
export type StudentMetricChangeLabel = z.infer<
  typeof StudentMetricChangeLabelSchema
>;

export const StudentMetricPairSchema = z.object({
  label: z.string(),
  baseline: z.number().nullable(),
  current: z.number().nullable(),
  growth: z.number().nullable(),
  metricKey: z.string().default("unknown"),
  unit: StudentMetricUnitSchema.default("unknown"),
  polarity: StudentMetricPolaritySchema.default("higher_better"),
  rawDelta: z.number().nullable().default(null),
  improvementDelta: z.number().nullable().default(null),
  changeLabel: StudentMetricChangeLabelSchema.default("Insufficient data"),
  baselineTimestamp: z.string().nullable().default(null),
  currentTimestamp: z.string().nullable().default(null),
});
export type StudentMetricPair = z.infer<typeof StudentMetricPairSchema>;

export const StudentHistoryRunSchema = z.object({
  id: z.string(),
  module: StudentReportModuleSchema,
  title: z.string(),
  timestamp: z.string(),
  status: z.string(),
  score: z.number().nullable(),
  details: z.record(z.string(), z.union([z.string(), z.number()])).default({}),
});
export type StudentHistoryRun = z.infer<typeof StudentHistoryRunSchema>;

export const StudentTrendPointSchema = z.object({
  timestamp: z.string(),
  label: z.string(),
  value: z.number().nullable(),
});
export type StudentTrendPoint = z.infer<typeof StudentTrendPointSchema>;

export const StudentModuleTrendSeriesSchema = z.object({
  cv: z.array(StudentTrendPointSchema),
  speech: z.array(StudentTrendPointSchema),
  simulation: z.array(StudentTrendPointSchema),
  interview: z.array(StudentTrendPointSchema),
});
export type StudentModuleTrendSeries = z.infer<
  typeof StudentModuleTrendSeriesSchema
>;

export const StudentModuleEngagementSchema = z.object({
  module: StudentReportModuleSchema,
  runCount: z.number().int().nonnegative(),
  firstRunAt: z.string().nullable(),
  lastRunAt: z.string().nullable(),
});
export type StudentModuleEngagement = z.infer<
  typeof StudentModuleEngagementSchema
>;

export const StudentInterviewRadarPointSchema = z.object({
  key: z.string(),
  label: z.string(),
  score: z.number().nullable(),
});
export type StudentInterviewRadarPoint = z.infer<
  typeof StudentInterviewRadarPointSchema
>;

export const StudentSpeechTargetAdherencePointSchema = z.object({
  metric: z.string(),
  actual: z.number().nullable(),
  target: z.number().nullable(),
  delta: z.number().nullable(),
});
export type StudentSpeechTargetAdherencePoint = z.infer<
  typeof StudentSpeechTargetAdherencePointSchema
>;

export const StudentSimulationSceneTypePointSchema = z.object({
  timestamp: z.string(),
  label: z.string(),
  mcq: z.number().nullable(),
  classify: z.number().nullable(),
  interaction: z.number().nullable(),
});
export type StudentSimulationSceneTypePoint = z.infer<
  typeof StudentSimulationSceneTypePointSchema
>;

export const StudentSimulationSceneTypeAverageSchema = z.object({
  key: z.string(),
  label: z.string(),
  helper: z.string(),
  average: z.number().nullable(),
});
export type StudentSimulationSceneTypeAverage = z.infer<
  typeof StudentSimulationSceneTypeAverageSchema
>;

export const StudentInsightChartsSchema = z.object({
  overallTrend: z.array(StudentTrendPointSchema).default([]),
  moduleTrends: StudentModuleTrendSeriesSchema.default({
    cv: [],
    speech: [],
    simulation: [],
    interview: [],
  }),
  moduleEngagement: z.array(StudentModuleEngagementSchema).default([]),
  interviewRadar: z.array(StudentInterviewRadarPointSchema).default([]),
  speechTargetAdherence: z
    .array(StudentSpeechTargetAdherencePointSchema)
    .default([]),
  simulationSceneTypeTrend: z
    .array(StudentSimulationSceneTypePointSchema)
    .default([]),
  simulationSceneTypeAverages: z
    .array(StudentSimulationSceneTypeAverageSchema)
    .default([]),
});
export type StudentInsightCharts = z.infer<typeof StudentInsightChartsSchema>;

export const StudentRecordSchema = z.object({
  displayName: z.string().nullable(),
  organizationName: z.string(),
  reportingPeriodLabel: z.string(),
  reportingPeriodFrom: z.string().nullable(),
  reportingPeriodTo: z.string().nullable(),
  memberSince: z.string().nullable(),
  firstActivityAt: z.string().nullable(),
  lastActivityAt: z.string().nullable(),
  totalSpeechMinutes: z.number().nullable(),
  interviewTurnCount: z.number().int().nonnegative(),
  interviewScoreCount: z.number().int().nonnegative(),
  dominantSimulationRole: z.string().nullable(),
  dominantSimulationCluster: z.string().nullable(),
  moduleEngagement: z.array(StudentModuleEngagementSchema).default([]),
});
export type StudentRecord = z.infer<typeof StudentRecordSchema>;

export const StudentInsightSummarySchema = z.object({
  keyWins: z.array(z.string()).default([]),
  attentionAreas: z.array(z.string()).default([]),
  confidenceNotes: z.array(z.string()).default([]),
});
export type StudentInsightSummary = z.infer<typeof StudentInsightSummarySchema>;

export const StudentReportPayloadSchema = z.object({
  organizationId: z.string(),
  userId: z.string(),
  studentName: z.string().nullable(),
  studentEmail: z.string().nullable(),
  organizationName: z.string(),
  generatedAt: z.string(),
  filters: StudentReportFiltersSchema,
  summary: z.array(StudentMetricPairSchema),
  workReadiness: z.array(StudentMetricPairSchema),
  simulationSkills: z.array(StudentMetricPairSchema),
  interviewSkills: z.array(StudentMetricPairSchema),
  speechSkills: z.array(StudentMetricPairSchema),
  cvSkills: z.array(StudentMetricPairSchema),
  histories: z.array(StudentHistoryRunSchema),
  interpretations: z.object({
    simulation: z.string(),
    interview: z.string(),
    speech: z.string(),
    cv: z.string(),
    recommendation: z.string(),
  }),
  studentRecord: StudentRecordSchema.default({
    displayName: null,
    organizationName: "",
    reportingPeriodLabel: "All time",
    reportingPeriodFrom: null,
    reportingPeriodTo: null,
    memberSince: null,
    firstActivityAt: null,
    lastActivityAt: null,
    totalSpeechMinutes: null,
    interviewTurnCount: 0,
    interviewScoreCount: 0,
    dominantSimulationRole: null,
    dominantSimulationCluster: null,
    moduleEngagement: [],
  }),
  insightCharts: StudentInsightChartsSchema.default({
    overallTrend: [],
    moduleTrends: {
      cv: [],
      speech: [],
      simulation: [],
      interview: [],
    },
    moduleEngagement: [],
    interviewRadar: [],
    speechTargetAdherence: [],
    simulationSceneTypeTrend: [],
    simulationSceneTypeAverages: [],
  }),
  insights: StudentInsightSummarySchema.default({
    keyWins: [],
    attentionAreas: [],
    confidenceNotes: [],
  }),
});
export type StudentReportPayload = z.infer<typeof StudentReportPayloadSchema>;

export const AdminWorkSimulationVisibilityModeSchema = z.enum([
  "ALL_ORGS",
  "SELECTED_ORGS",
]);
export type AdminWorkSimulationVisibilityMode = z.infer<
  typeof AdminWorkSimulationVisibilityModeSchema
>;

export const AdminWorkSimulationGenerateRowSchema = z.object({
  cluster: z.string().min(1),
  role: z.string().min(1),
  taskCount: z.coerce.number().int().min(1).max(4).default(3),
});
export type AdminWorkSimulationGenerateRow = z.infer<
  typeof AdminWorkSimulationGenerateRowSchema
>;

export const AdminWorkSimulationGenerationItemStatusSchema = z.enum([
  "queued",
  "running",
  "completed",
  "failed",
  "degraded",
]);
export type AdminWorkSimulationGenerationItemStatus = z.infer<
  typeof AdminWorkSimulationGenerationItemStatusSchema
>;

export const AdminWorkSimulationGenerationItemSchema = z.object({
  id: z.string(),
  batchId: z.string(),
  cluster: z.string(),
  role: z.string(),
  taskCount: z.number().int(),
  status: AdminWorkSimulationGenerationItemStatusSchema,
  progressPercent: z.number().min(0).max(100),
  templateId: z.string().nullable(),
  workflowId: z.string().nullable(),
  runId: z.string().nullable(),
  message: z.string().nullable(),
  error: z.string().nullable(),
  startedAt: z.string().nullable(),
  completedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AdminWorkSimulationGenerationItem = z.infer<
  typeof AdminWorkSimulationGenerationItemSchema
>;

export const AdminWorkSimulationGenerationBatchStatusSchema = z.enum([
  "queued",
  "running",
  "completed",
  "failed",
  "partial",
]);
export type AdminWorkSimulationGenerationBatchStatus = z.infer<
  typeof AdminWorkSimulationGenerationBatchStatusSchema
>;

export const AdminWorkSimulationGenerationBatchSchema = z.object({
  id: z.string(),
  adminId: z.string(),
  status: AdminWorkSimulationGenerationBatchStatusSchema,
  visibilityMode: AdminWorkSimulationVisibilityModeSchema,
  organizationIds: z.array(z.string()),
  totalItems: z.number().int().nonnegative(),
  completedItems: z.number().int().nonnegative(),
  failedItems: z.number().int().nonnegative(),
  progressPercent: z.number().min(0).max(100),
  createdAt: z.string(),
  updatedAt: z.string(),
  startedAt: z.string().nullable(),
  completedAt: z.string().nullable(),
});
export type AdminWorkSimulationGenerationBatch = z.infer<
  typeof AdminWorkSimulationGenerationBatchSchema
>;

export const AdminWorkSimulationStreamSceneTypeSchema = z.enum([
  "DESCRIPTION",
  "CHOICE",
  "CLASSIFY",
  "INTERACTION",
]);
export type AdminWorkSimulationStreamSceneType = z.infer<
  typeof AdminWorkSimulationStreamSceneTypeSchema
>;

export const AdminWorkSimulationStreamEventSchema = z.discriminatedUnion(
  "type",
  [
    z.object({
      type: z.literal("snapshot"),
      batch: AdminWorkSimulationGenerationBatchSchema,
      items: z.array(AdminWorkSimulationGenerationItemSchema),
      timestamp: z.string(),
    }),
    z.object({
      type: z.literal("item_update"),
      item: AdminWorkSimulationGenerationItemSchema,
      timestamp: z.string(),
    }),
    z.object({
      type: z.literal("task_progress"),
      itemId: z.string(),
      cluster: z.string(),
      role: z.string(),
      taskSlot: z.number().int().min(1),
      phase: z.enum(["started", "completed"]),
      message: z.string().nullable(),
      timestamp: z.string(),
    }),
    z.object({
      type: z.literal("scene_generated"),
      itemId: z.string(),
      cluster: z.string(),
      role: z.string(),
      taskSlot: z.number().int().min(1),
      sceneTitle: z.string().nullable(),
      sceneType: AdminWorkSimulationStreamSceneTypeSchema,
      timestamp: z.string(),
    }),
    z.object({
      type: z.literal("batch_status"),
      batchId: z.string(),
      status: AdminWorkSimulationGenerationBatchStatusSchema,
      totalItems: z.number().int().nonnegative(),
      completedItems: z.number().int().nonnegative(),
      failedItems: z.number().int().nonnegative(),
      progressPercent: z.number().min(0).max(100),
      message: z.string().nullable(),
      timestamp: z.string(),
    }),
  ],
);
export type AdminWorkSimulationStreamEvent = z.infer<
  typeof AdminWorkSimulationStreamEventSchema
>;
