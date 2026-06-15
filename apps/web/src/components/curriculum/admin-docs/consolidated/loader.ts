import { materializeDoc, Prisma } from "@thorneai/db";

import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import type {
  BranchRow,
  ConsolidatedDocData,
  ConsolidatedPersona,
  DocMeta,
  SnapshotRow,
  TreeUnit,
  UpdateRow,
  VersionRow,
} from "./types";

function toHex(value: Uint8Array | Buffer | null | undefined): string | null {
  if (!value) return null;
  return Buffer.from(value).toString("hex");
}

// cuid ids in this app are 25 chars of [a-z0-9] (Prisma `@default(cuid())`).
// Accept the slightly wider 24–32 range to stay forwards-compat with cuid2
// without admitting uppercase variants that don't actually exist in our DB.
const DOC_ID_RE = /^[a-z0-9]{24,32}$/;

/** SSR-side fetch for the entire consolidated doc page. Returns null if
 *  the docId is not found.
 *
 *  `persona` controls which fields are filled. Non-admin personas never
 *  see staff names/emails in the History timeline — those rows are
 *  reduced to `authorId` only. The viewer body + version list + branch
 *  list are identical for every persona. */
export async function loadConsolidatedDoc(
  docId: string,
  persona: ConsolidatedPersona,
): Promise<ConsolidatedDocData | null> {
  if (!DOC_ID_RE.test(docId)) return null;

  const doc = await prisma.curriculumDoc.findUnique({
    where: { id: docId },
  });
  if (!doc) return null;

  const [versions, branches, updates, snapshots, viewPlate] = await Promise.all(
    [
      prisma.curriculumDocVersion.findMany({
        where: { docId },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          name: true,
          createdAt: true,
          branchId: true,
          summary: true,
        },
      }),
      prisma.curriculumDocBranch.findMany({
        where: { docId },
        orderBy: { createdAt: "asc" },
        select: {
          id: true,
          name: true,
          status: true,
          parentBranchId: true,
          forkedAtVersion: true,
          mergedAt: true,
          mergedIntoId: true,
        },
      }),
      // The Yjs `update` column is only used downstream for `.length`.
      // Pulling the full Bytes per row turned ~50 deltas into a
      // multi-MB transfer on big lessons — fetch just the size.
      prisma.$queryRaw<
        {
          id: string;
          created_at: Date;
          kind: string;
          author_id: string | null;
          branch_id: string | null;
          summary: string | null;
          size: bigint;
        }[]
      >(Prisma.sql`
        SELECT id,
               created_at,
               kind::text AS kind,
               author_id,
               branch_id,
               summary,
               octet_length("update") AS size
          FROM curriculum_doc_updates
         WHERE doc_id = ${docId}
         ORDER BY created_at DESC
         LIMIT 50
      `),
      // Same trick for snapshots — `snapshot_blob` was only being read
      // to compute byte length, but the blob itself is the big one
      // (50–200 KB per row × 20 rows). `state_vector` stays as a real
      // column read since we hex it client-side.
      prisma.$queryRaw<
        {
          id: string;
          created_at: Date;
          branch_id: string | null;
          state_vector: Uint8Array;
          content_hash: string;
          blob_bytes: bigint;
        }[]
      >(Prisma.sql`
        SELECT id,
               created_at,
               branch_id,
               state_vector,
               content_hash,
               octet_length(snapshot_blob) AS blob_bytes
          FROM curriculum_doc_snapshots
         WHERE doc_id = ${docId}
         ORDER BY created_at DESC
         LIMIT 20
      `),
      materializeDoc(docId).catch((err: unknown) => {
        // Swallowing this silently masked at least one real bug where
        // a corrupt update made every viewer render as "No content yet."
        // Log it; the page still works degraded.
        logger.error(
          { err, docId },
          "[consolidated] materializeDoc failed; rendering empty body",
        );
        return [] as unknown[];
      }),
    ],
  );

  let tree: TreeUnit[] | null = null;
  let context: ConsolidatedDocData["context"] = null;
  let targetLabel = `${doc.scope} · ${doc.targetType} · ${doc.targetId}`;

  if (doc.targetType === "lesson") {
    const lesson = await prisma.curriculumLesson.findUnique({
      where: { id: doc.targetId },
      select: {
        title: true,
        grade: true,
        week: {
          select: {
            unit: {
              select: { templateId: true },
            },
          },
        },
      },
    });
    if (lesson) {
      targetLabel = lesson.title;
      const templateId = lesson.week.unit.templateId;
      const template = await prisma.curriculumTemplate.findUnique({
        where: { id: templateId },
        select: { slug: true, name: true },
      });
      if (template) {
        context = {
          templateSlug: template.slug,
          templateName: template.name,
          grade: lesson.grade,
        };
      }

      const units = await prisma.curriculumUnit.findMany({
        where: { templateId },
        orderBy: { order: "asc" },
        select: {
          order: true,
          name: true,
          weeks: {
            orderBy: { weekNumber: "asc" },
            select: {
              weekNumber: true,
              title: true,
              lessons: {
                where: { grade: lesson.grade },
                orderBy: { order: "asc" },
                select: {
                  id: true,
                  docId: true,
                  title: true,
                  order: true,
                },
              },
            },
          },
        },
      });
      tree = units.map((u) => ({
        order: u.order,
        name: u.name,
        weeks: u.weeks.map((w) => ({
          weekNumber: w.weekNumber,
          title: w.title,
          lessons: w.lessons.map((l) => ({
            id: l.id,
            docId: l.docId ?? null,
            title: l.title,
            order: l.order,
          })),
        })),
      }));
    }
  }

  const meta: DocMeta = {
    id: doc.id,
    scope: doc.scope,
    targetType: doc.targetType,
    targetId: doc.targetId,
    contentHashFull: doc.latestContentHash,
    contentHashShort: doc.latestContentHash.slice(0, 12),
    latestStateVectorHex: toHex(doc.latestStateVector),
    parentStateVectorHex: toHex(doc.parentStateVector),
    parentDocId: doc.parentDocId ?? null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };

  const versionRows: VersionRow[] = versions.map((v) => ({
    id: v.id,
    name: v.name,
    createdAt: v.createdAt.toISOString(),
    branchId: v.branchId ?? null,
    summary: v.summary ?? null,
  }));

  const branchRows: BranchRow[] = branches.map((b) => ({
    id: b.id,
    name: b.name,
    status: b.status as BranchRow["status"],
    parentBranchId: b.parentBranchId ?? null,
    forkedAtVersion: b.forkedAtVersion ?? null,
    mergedAt: b.mergedAt ? b.mergedAt.toISOString() : null,
    mergedIntoId: b.mergedIntoId ?? null,
  }));

  // Resolve display names ONLY for admin persona. Teachers and
  // org-admins both reach this loader through the class-lesson route,
  // and they have no business seeing the staff member who last regen'd
  // the master doc — that's a leak of internal team identities through
  // the SSR'd HTML payload.
  const isAdmin = persona.kind === "admin";
  const authorIds = isAdmin
    ? Array.from(
        new Set(updates.map((u) => u.author_id).filter((x): x is string => !!x)),
      )
    : [];
  const authors = authorIds.length
    ? await prisma.user.findMany({
        where: { id: { in: authorIds } },
        select: { id: true, name: true, email: true },
      })
    : [];
  const authorById = new Map(authors.map((a) => [a.id, a]));

  const updateRows: UpdateRow[] = updates.map((u) => {
    const author = isAdmin && u.author_id ? authorById.get(u.author_id) : null;
    return {
      id: u.id,
      createdAt: u.created_at.toISOString(),
      kind: u.kind,
      authorId: isAdmin ? (u.author_id ?? null) : null,
      authorName: author?.name ?? null,
      authorEmail: isAdmin ? (author?.email ?? null) : null,
      branchId: u.branch_id ?? null,
      size: Number(u.size),
      summary: u.summary ?? null,
    };
  });

  const snapshotRows: SnapshotRow[] = snapshots.map((s) => ({
    id: s.id,
    createdAt: s.created_at.toISOString(),
    branchId: s.branch_id ?? null,
    stateVectorHex: toHex(s.state_vector),
    contentHash: s.content_hash,
    blobBytes: Number(s.blob_bytes),
  }));

  return {
    doc: meta,
    targetLabel,
    tree,
    context,
    versions: versionRows,
    branches: branchRows,
    updates: updateRows,
    snapshots: snapshotRows,
    viewPlate: viewPlate as unknown[],
  };
}
