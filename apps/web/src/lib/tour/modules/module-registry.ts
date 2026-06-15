import { ModuleTourConfig } from "./types";

export const MODULE_TOUR_REGISTRY: Record<string, ModuleTourConfig> = {};

export function registerModuleTour(config: ModuleTourConfig): void {
  MODULE_TOUR_REGISTRY[config.moduleId] = config;
}

export function getModuleTourConfig(moduleId: string): ModuleTourConfig | undefined {
  return MODULE_TOUR_REGISTRY[moduleId];
}
