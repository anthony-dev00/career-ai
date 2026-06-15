import { WORK_SIMULATION_CATALOG as workSimulationDataRaw } from "@thorneai/types/simulations";
import { z } from "zod";

import { RubricKeyEnum } from "./tasks";

const WorkSimulationRoleSchema = z.object({
  name: z.string().min(1),
  image: z.string().url(),
});

const WorkSimulationClusterSchema = z.object({
  image: z.string().url(),
  job_roles: WorkSimulationRoleSchema.array().nonempty(),
});

const WorkSimulationDataSchema = z.record(WorkSimulationClusterSchema);

export const WORK_SIMULATION_DATA = WorkSimulationDataSchema.parse(
  workSimulationDataRaw,
);

export type WorkSimulationData = typeof WORK_SIMULATION_DATA;
export type CareerCluster = keyof WorkSimulationData;
export type WorkSimulationRole =
  WorkSimulationData[CareerCluster]["job_roles"][number];

const CLUSTER_ENTRIES = Object.entries(WORK_SIMULATION_DATA) as [
  CareerCluster,
  WorkSimulationData[CareerCluster],
][];

export const CAREER_CLUSTERS = CLUSTER_ENTRIES.map(
  ([cluster]) => cluster,
) as CareerCluster[];

export const CLUSTER_IMAGES = Object.fromEntries(
  CLUSTER_ENTRIES.map(([cluster, clusterData]) => [cluster, clusterData.image]),
) as Record<CareerCluster, string>;

export const CLUSTER_ROLE_DATA = Object.fromEntries(
  CLUSTER_ENTRIES.map(([cluster, clusterData]) => [
    cluster,
    clusterData.job_roles,
  ]),
) as Record<CareerCluster, WorkSimulationRole[]>;

export const CAREER_CLUSTER_ROLES = Object.fromEntries(
  Object.entries(CLUSTER_ROLE_DATA).map(([cluster, roles]) => [
    cluster,
    roles.map((role) => role.name),
  ]),
) as Record<CareerCluster, readonly string[]>;

export const ROLE_IMAGE_MAP = Object.fromEntries(
  Object.entries(CLUSTER_ROLE_DATA).map(([cluster, roles]) => [
    cluster,
    Object.fromEntries(roles.map((role) => [role.name, role.image])),
  ]),
) as Record<CareerCluster, Record<string, string>>;

export type RubricKey = z.infer<typeof RubricKeyEnum>;

const CAREER_CLUSTER_ENUM = CAREER_CLUSTERS as [
  CareerCluster,
  ...CareerCluster[],
];

export const SimulationSpecSchema = z.object({
  role: z.string().min(1),
  cluster: z.enum(CAREER_CLUSTER_ENUM),
  version: z.number().int().positive().default(1),
  seed: z.number().int().min(1000).max(9999).nullable(),
  scenarioBrief: z.string().nullable(),
  scenarioGoals: z.array(z.string()).nonempty().nullable(),
  focusAreas: z.array(z.string()).nullable(),
  policyNotes: z.array(z.string()).nullable(),
  personaNotes: z.array(z.string()).nullable(),
  requiredScenes: z.array(z.string()).nullable(),
  forbiddenScenes: z.array(z.string()).nullable(),
  rubricEmphasis: RubricKeyEnum.array().nullable(),
});
export type SimulationSpec = z.infer<typeof SimulationSpecSchema>;
