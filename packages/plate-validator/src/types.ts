/**
 * A single node in a Plate tree. We use a structural minimum that
 * any Plate tree conforms to; specific node types may add fields.
 */
export interface PlateNode {
  type?: string;
  text?: string;
  children?: PlateNode[];
  [key: string]: unknown;
}

/** The root of a Plate document. */
export type PlateValue = PlateNode[];

export interface ValidationError {
  /** Slash-delimited JSON path to the offending node, e.g. "/3/children/1". */
  path: string;
  /** Machine-readable rule identifier. */
  rule: string;
  /** Human-readable message. */
  message: string;
  /** Optional context for debugging. */
  received?: unknown;
  expected?: unknown;
}

export type ValidationResult =
  | { ok: true; value: PlateValue }
  | { ok: false; errors: ValidationError[] };

export interface ValidatorConfig {
  /** Override allowlisted element node types. */
  allowedTypes?: ReadonlySet<string>;
  /** Override allowlisted mark keys (e.g. "bold", "italic"). */
  allowedMarks?: ReadonlySet<string>;
  /** Maximum tree depth. Default 20. */
  maxDepth?: number;
  /** Maximum total node count. Default 5000. */
  maxNodes?: number;
  /** Regex string that image `url` must match. Default `^(https://|/static/)`. */
  imageUrlPattern?: RegExp;
}
