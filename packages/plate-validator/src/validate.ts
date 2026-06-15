import {
  DEFAULT_ALLOWED_MARKS,
  DEFAULT_ALLOWED_TYPES,
  DEFAULT_IMAGE_URL_PATTERN,
  DEFAULT_MAX_DEPTH,
  DEFAULT_MAX_NODES,
} from "./allowlist.js";
import { runRules } from "./rules.js";
import type {
  PlateNode,
  PlateValue,
  ValidationError,
  ValidationResult,
  ValidatorConfig,
} from "./types.js";

export function validatePlateTree(
  value: unknown,
  config: ValidatorConfig = {},
): ValidationResult {
  if (!Array.isArray(value)) {
    const err: ValidationError = {
      path: "",
      rule: "root-must-be-array",
      message: "Plate tree root must be an array of nodes.",
      received: typeof value,
      expected: "array",
    };
    return { ok: false, errors: [err] };
  }
  const ctx = {
    allowedTypes: config.allowedTypes ?? DEFAULT_ALLOWED_TYPES,
    allowedMarks: config.allowedMarks ?? DEFAULT_ALLOWED_MARKS,
    maxDepth: config.maxDepth ?? DEFAULT_MAX_DEPTH,
    maxNodes: config.maxNodes ?? DEFAULT_MAX_NODES,
    imageUrlPattern: config.imageUrlPattern ?? DEFAULT_IMAGE_URL_PATTERN,
  };
  const errors = runRules(value as PlateNode[], ctx);
  if (errors.length === 0) {
    return { ok: true, value: value as PlateValue };
  }
  return { ok: false, errors };
}
