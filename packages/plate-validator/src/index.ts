export type {
  PlateNode,
  PlateValue,
  ValidationError,
  ValidationResult,
  ValidatorConfig,
} from "./types.js";
export { validatePlateTree } from "./validate.js";
export {
  DEFAULT_ALLOWED_TYPES,
  DEFAULT_ALLOWED_MARKS,
  DEFAULT_IMAGE_URL_PATTERN,
  DEFAULT_MAX_DEPTH,
  DEFAULT_MAX_NODES,
} from "./allowlist.js";
