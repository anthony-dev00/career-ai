/**
 * Single source of truth for the bulk-invite spreadsheet schema.
 *
 * Used by:
 *   - GET /api/invites/template — generates the downloadable .csv/.xlsx
 *     reference file the admin/teacher hands to their assistants.
 *   - POST /api/invites/bulk — parses uploaded files using the same column
 *     order, so the reference download and the parser can never drift.
 *   - The shared BulkInviteCard UI — renders the helper hints (truthy
 *     IDD values, role-specific column list).
 *
 * Keep this file Node + browser safe (no Prisma imports). The role enum
 * values mirror `OrganizationMemberRole` but are inlined to avoid pulling
 * `@thorneai/db` into the client bundle.
 */
import type { OrganizationMemberRole } from "@thorneai/db";

export type InviteRole = OrganizationMemberRole;

/// Truthy strings the IDD column accepts. Case-insensitive; whitespace
/// trimmed before comparison. Anything else (including blank) → false.
/// Surfaced verbatim in the UI so the admin sees what we accept without
/// guessing — keep the list short and unambiguous.
export const IDD_TRUTHY_VALUES = ["true", "yes", "1"] as const;

export function parseIddCell(raw: unknown): boolean {
  if (raw === true) return true;
  if (raw === false || raw === null || raw === undefined) return false;
  const str = String(raw).trim().toLowerCase();
  return (IDD_TRUTHY_VALUES as readonly string[]).includes(str);
}

type ColumnSpec = {
  /// Header rendered in the downloaded reference file.
  header: string;
  /// Lowercased aliases accepted in the upload header row. The first
  /// alias is the canonical form. Matching is whitespace-insensitive.
  aliases: string[];
  required: boolean;
  /// Sample value written into the first row of the reference file so
  /// the admin sees the shape (e.g. "student@example.com").
  sample: string;
};

export type InviteTemplate = {
  role: InviteRole;
  /// Display label used in the reference filename and UI title.
  displayLabel: string;
  columns: ColumnSpec[];
};

const EMAIL_COLUMN: ColumnSpec = {
  header: "email",
  aliases: ["email", "email address", "e-mail"],
  required: true,
  sample: "student@example.com",
};

const FIRST_NAME_COLUMN: ColumnSpec = {
  header: "firstName",
  aliases: ["firstname", "first name", "given name"],
  required: false,
  sample: "Jamie",
};

const LAST_NAME_COLUMN: ColumnSpec = {
  header: "lastName",
  aliases: ["lastname", "last name", "surname", "family name"],
  required: false,
  sample: "Rivera",
};

const IDD_COLUMN: ColumnSpec = {
  header: "IDD",
  aliases: ["idd", "is idd", "is_idd"],
  required: false,
  sample: IDD_TRUTHY_VALUES[0],
};

export const INVITE_TEMPLATES: Record<InviteRole, InviteTemplate> = {
  STUDENT: {
    role: "STUDENT",
    displayLabel: "Students",
    columns: [EMAIL_COLUMN, FIRST_NAME_COLUMN, LAST_NAME_COLUMN, IDD_COLUMN],
  },
  TEACHER: {
    role: "TEACHER",
    displayLabel: "Teachers",
    // Teachers never carry the IDD flag — IDD is a student-only attribute.
    columns: [EMAIL_COLUMN, FIRST_NAME_COLUMN, LAST_NAME_COLUMN],
  },
  ORG_ADMIN: {
    role: "ORG_ADMIN",
    displayLabel: "Org admins",
    columns: [EMAIL_COLUMN, FIRST_NAME_COLUMN, LAST_NAME_COLUMN],
  },
};

export type ParsedInviteRow = {
  /// 1-based row number in the source file (header excluded). Reported
  /// back in the API response so the UI can highlight bad rows.
  rowNumber: number;
  email: string;
  name: string | null;
  isIDD: boolean;
};

export type ParseInviteRowsResult = {
  rows: ParsedInviteRow[];
  errors: { rowNumber: number; message: string }[];
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function normalizeHeader(value: unknown): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ");
}

function buildHeaderIndex(
  template: InviteTemplate,
  rawHeaders: unknown[],
): { columnIndex: Record<string, number>; missing: string[] } {
  const lowered = rawHeaders.map(normalizeHeader);
  const columnIndex: Record<string, number> = {};
  const missing: string[] = [];

  for (const col of template.columns) {
    const idx = lowered.findIndex((h) => col.aliases.includes(h));
    if (idx >= 0) {
      columnIndex[col.header] = idx;
    } else if (col.required) {
      missing.push(col.header);
    }
  }
  return { columnIndex, missing };
}

/**
 * Parse a 2D table (header row + data rows) against a role-specific
 * template. Tolerates extra columns (ignored) and missing optional
 * columns. Hard-fails when a required column header is absent.
 *
 * Inputs come from CSV (`csv-parse`) or XLSX (`xlsx.utils.sheet_to_json
 * { header: 1 }`) — both produce `unknown[][]` so the caller doesn't have
 * to fork on file type.
 */
export function parseInviteRows(
  template: InviteTemplate,
  table: unknown[][],
): ParseInviteRowsResult {
  if (table.length === 0) {
    return { rows: [], errors: [{ rowNumber: 0, message: "File is empty" }] };
  }

  const [headerRow, ...dataRows] = table;
  const { columnIndex, missing } = buildHeaderIndex(template, headerRow ?? []);
  if (missing.length > 0) {
    return {
      rows: [],
      errors: [
        {
          rowNumber: 0,
          message: `Missing required column(s): ${missing.join(", ")}`,
        },
      ],
    };
  }

  const rows: ParsedInviteRow[] = [];
  const errors: { rowNumber: number; message: string }[] = [];

  dataRows.forEach((row, idx) => {
    const rowNumber = idx + 1; // 1-based, header excluded
    // Skip blank rows entirely (Excel exports often pad with empties).
    const isBlank =
      !row ||
      row.every((cell) => cell === null || cell === undefined || String(cell).trim() === "");
    if (isBlank) return;

    const cell = (header: string): unknown => {
      const i = columnIndex[header];
      return i === undefined ? undefined : row[i];
    };

    const rawEmail = String(cell("email") ?? "").trim().toLowerCase();
    if (!rawEmail) {
      errors.push({ rowNumber, message: "Missing email" });
      return;
    }
    if (!EMAIL_RE.test(rawEmail)) {
      errors.push({ rowNumber, message: `Invalid email: ${rawEmail}` });
      return;
    }

    const first = String(cell("firstName") ?? "").trim();
    const last = String(cell("lastName") ?? "").trim();
    const composedName = [first, last].filter(Boolean).join(" ").trim();
    const name = composedName.length > 0 ? composedName : null;

    // IDD applies only to students — silently ignore the column for other
    // roles even if the admin uploaded the wrong template variant.
    const hasIddColumn = template.columns.some((c) => c.header === "IDD");
    const isIDD = hasIddColumn ? parseIddCell(cell("IDD")) : false;

    rows.push({ rowNumber, email: rawEmail, name, isIDD });
  });

  return { rows, errors };
}

/**
 * Render the reference table (header + sample row) for a role, returned
 * as a 2D string array. The download endpoint serializes this to either
 * CSV (papaparse-style join) or XLSX (sheetjs `aoa_to_sheet`).
 */
export function buildReferenceTable(template: InviteTemplate): string[][] {
  return [
    template.columns.map((c) => c.header),
    template.columns.map((c) => c.sample),
  ];
}
