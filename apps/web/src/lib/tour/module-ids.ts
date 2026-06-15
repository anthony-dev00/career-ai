export const KNOWN_MODULE_TOUR_IDS = [
  "interview",
  "speech",
  "cv",
  "cv-builder",
  "simulation",
] as const;

export type KnownModuleTourId = (typeof KNOWN_MODULE_TOUR_IDS)[number];

export function isKnownModuleTourId(
  moduleId: string,
): moduleId is KnownModuleTourId {
  return KNOWN_MODULE_TOUR_IDS.includes(moduleId as KnownModuleTourId);
}
