import workSimulationDataRaw from "./work-simulation-data.json";

/**
 * Career-cluster catalog for the work-simulation feature.
 *
 * Owned by `@thorneai/types` so apps/web (Next.js) and apps/ai (Mastra) can
 * share one source of truth without reaching across app boundaries — see
 * git history for the prior cross-app import that broke `turbo prune` builds.
 *
 * Shape: `Record<clusterName, { image: string; job_roles: { name: string; image: string }[] }>`
 */

export interface WorkSimulationRole {
  name: string;
  image: string;
}

export interface WorkSimulationCluster {
  image: string;
  job_roles: WorkSimulationRole[];
}

export type WorkSimulationCatalog = Record<string, WorkSimulationCluster>;

export const WORK_SIMULATION_CATALOG =
  workSimulationDataRaw as WorkSimulationCatalog;
