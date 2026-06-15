/** Which persona is viewing the consolidated doc page. Controls which
 *  tabs are visible and where the Edit button goes. The viewer body +
 *  history + compare are identical for every persona — Branches is
 *  master-only and stays admin-only. */
export type ConsolidatedPersona =
  | { kind: "admin" }
  | { kind: "teacher"; classId: string; lessonId: string }
  | { kind: "org-admin"; classId: string; lessonId: string };

export interface TreeLesson {
  id: string;
  docId: string | null;
  title: string;
  order: number;
}
export interface TreeWeek {
  weekNumber: number;
  title: string;
  lessons: TreeLesson[];
}
export interface TreeUnit {
  order: number;
  name: string;
  weeks: TreeWeek[];
}

export interface VersionRow {
  id: string;
  name: string;
  createdAt: string;
  branchId: string | null;
  summary: string | null;
}

export interface BranchRow {
  id: string;
  name: string;
  status: "OPEN" | "MERGED" | "ABANDONED";
  parentBranchId: string | null;
  forkedAtVersion: string | null;
  mergedAt: string | null;
  mergedIntoId: string | null;
}

export interface UpdateRow {
  id: string;
  createdAt: string;
  kind: string;
  authorId: string | null;
  /** Pre-resolved display name for the author. Falls back to "system" when
   *  authorId is null (e.g. seed bootstrap rows) or the user has since
   *  been deleted. */
  authorName: string | null;
  authorEmail: string | null;
  branchId: string | null;
  size: number;
  summary: string | null;
}

export interface SnapshotRow {
  id: string;
  createdAt: string;
  branchId: string | null;
  stateVectorHex: string | null;
  contentHash: string;
  blobBytes: number;
}

export interface DocMeta {
  id: string;
  scope: string;
  targetType: string;
  targetId: string;
  contentHashShort: string;
  contentHashFull: string;
  latestStateVectorHex: string | null;
  parentStateVectorHex: string | null;
  parentDocId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ConsolidatedDocData {
  doc: DocMeta;
  /** Display label like "What Is a Resume For?" or fallback */
  targetLabel: string;
  /** Optional sibling tree when targetType === "lesson". */
  tree: TreeUnit[] | null;
  /** Slug + grade + template name for breadcrumb / context. */
  context: {
    templateSlug: string;
    templateName: string;
    grade: number;
  } | null;
  versions: VersionRow[];
  branches: BranchRow[];
  updates: UpdateRow[];
  snapshots: SnapshotRow[];
  /** Materialized read-only Plate value of the current (HEAD) state. */
  viewPlate: unknown[];
}
