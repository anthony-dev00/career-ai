export { prisma } from "./client.js"; // exports instance of prisma
export * from "./generated/client.js";
export { ensureTeksSeeded, warnIfTeksEmpty } from "./checks.js";
export { contentHashOfPlate } from "./curriculum/content-hash.js";
export {
  createDocWithInitialPlate,
  appendPlateUpdate,
  materializeDoc,
  materializeBranchSelection,
  tagVersion,
  forkDoc,
  createBranch,
  reanchorParent,
  getLatestStateVector,
  isDocStale,
} from "./curriculum/doc-service.js";
export type {
  CreateDocParams,
  AppendUpdateParams,
  AppendResult,
  MaterializeOptions,
} from "./curriculum/doc-service.js";
export { seedTemplates } from "./seed/templates.js";
export { seedLessons } from "./seed/lessons.js";
export { seedCredentialAccount } from "./credential.js";
export type { SeedCredentialAccountInput } from "./credential.js";
