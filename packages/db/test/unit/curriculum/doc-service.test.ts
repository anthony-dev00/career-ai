import { describe, it, expect, vi } from "vitest";
import {
  createDocWithInitialPlate,
  appendPlateUpdate,
  materializeDoc,
  tagVersion,
  forkDoc,
  createBranch,
} from "../../../src/curriculum/doc-service.js";

/**
 * Minimal in-memory mock of the Prisma client operations doc-service uses.
 * This is NOT a full PrismaClient — we only stub the methods touched.
 */
interface DocRow {
  id: string;
  scope: string;
  targetType: string;
  targetId: string;
  parentDocId: string | null;
  parentStateVector: Buffer | null;
  latestStateVector: Buffer;
  latestContentHash: string;
  createdAt: Date;
  updatedAt: Date;
}
interface UpdateRow {
  id: string;
  docId: string;
  branchId: string | null;
  update: Buffer;
  kind: string;
  authorId: string | null;
  summary: string | null;
  createdAt: Date;
}
interface SnapshotRow {
  id: string;
  docId: string;
  branchId: string | null;
  stateVector: Buffer;
  snapshotBlob: Buffer;
  contentHash: string;
  createdAt: Date;
}
interface VersionRow {
  id: string;
  docId: string;
  branchId: string | null;
  name: string;
  stateVector: Buffer;
  authorId: string | null;
  summary: string | null;
  createdAt: Date;
}
interface BranchRow {
  id: string;
  docId: string;
  name: string;
  parentBranchId: string | null;
  forkedAtVersion: string | null;
  mergedIntoId: string | null;
  mergedAt: Date | null;
  status: string;
  createdAt: Date;
}

function makeMockPrisma() {
  const docs: DocRow[] = [];
  const updates: UpdateRow[] = [];
  const snapshots: SnapshotRow[] = [];
  const versions: VersionRow[] = [];
  const branches: BranchRow[] = [];
  let idCounter = 0;
  let clockMs = Date.now();
  const genId = () => `id-${++idCounter}`;
  // Monotonic clock: each insert advances by 1ms so ordering is unambiguous
  // even when several rows are written in the same synchronous tick.
  const nextDate = () => new Date(++clockMs);

  const client: any = {
    curriculumDoc: {
      create: vi.fn(async ({ data }: any) => {
        const now = nextDate();
        const row: DocRow = {
          id: genId(),
          createdAt: now,
          updatedAt: now,
          parentDocId: null,
          parentStateVector: null,
          ...data,
        };
        docs.push(row);
        return row;
      }),
      findUniqueOrThrow: vi.fn(async ({ where }: any) => {
        const row = docs.find((d) => d.id === where.id);
        if (!row) throw new Error(`CurriculumDoc ${where.id} not found`);
        return row;
      }),
      findUnique: vi.fn(async ({ where, include }: any) => {
        const row = docs.find((d) => d.id === where.id);
        if (!row) return null;
        if (include?.snapshots) {
          const snaps = snapshots
            .filter((s) => s.docId === row.id)
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
            .slice(0, include.snapshots.take ?? snapshots.length);
          return { ...row, snapshots: snaps };
        }
        return row;
      }),
      update: vi.fn(async ({ where, data }: any) => {
        const row = docs.find((d) => d.id === where.id);
        if (!row) throw new Error("not found");
        Object.assign(row, data, { updatedAt: nextDate() });
        return row;
      }),
    },
    curriculumDocUpdate: {
      create: vi.fn(async ({ data }: any) => {
        const row: UpdateRow = {
          id: genId(),
          createdAt: nextDate(),
          branchId: null,
          authorId: null,
          summary: null,
          ...data,
        };
        updates.push(row);
        return row;
      }),
      findMany: vi.fn(async ({ where }: any) => {
        let rows = updates.filter(
          (u) => u.docId === where.docId && (where.branchId ?? null) === (u.branchId ?? null),
        );
        if (where.createdAt?.gt) rows = rows.filter((u) => u.createdAt > where.createdAt.gt);
        rows.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
        return rows;
      }),
    },
    curriculumDocSnapshot: {
      create: vi.fn(async ({ data }: any) => {
        const row: SnapshotRow = {
          id: genId(),
          createdAt: nextDate(),
          branchId: null,
          ...data,
        };
        snapshots.push(row);
        return row;
      }),
      findFirst: vi.fn(async ({ where }: any) => {
        const rows = snapshots.filter(
          (s) => s.docId === where.docId && (where.branchId ?? null) === (s.branchId ?? null),
        );
        rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        return rows[0] ?? null;
      }),
    },
    curriculumDocVersion: {
      create: vi.fn(async ({ data }: any) => {
        const row: VersionRow = {
          id: genId(),
          createdAt: nextDate(),
          branchId: null,
          authorId: null,
          summary: null,
          ...data,
        };
        versions.push(row);
        return row;
      }),
      findUniqueOrThrow: vi.fn(async ({ where }: any) => {
        const row = versions.find((v) => v.id === where.id);
        if (!row) throw new Error("Version not found");
        return row;
      }),
    },
    curriculumDocBranch: {
      create: vi.fn(async ({ data }: any) => {
        const row: BranchRow = {
          id: genId(),
          createdAt: nextDate(),
          parentBranchId: null,
          forkedAtVersion: null,
          mergedIntoId: null,
          mergedAt: null,
          ...data,
        };
        branches.push(row);
        return row;
      }),
    },
    $transaction: vi.fn(async (fn: any) => fn(client)),
  };

  return { client, docs, updates, snapshots, versions, branches };
}

describe("doc-service (Phase 1 dual-write)", () => {
  it("createDocWithInitialPlate creates doc, snapshot, update, v1 tag", async () => {
    const mock = makeMockPrisma();
    const plate = [{ type: "p", children: [{ text: "v1" }] }];
    const doc = await createDocWithInitialPlate(
      { scope: "MASTER", targetType: "lesson", targetId: "lesson-1", authorId: "system", plate },
      mock.client,
    );
    expect(doc.id).toBeTruthy();
    expect(mock.docs).toHaveLength(1);
    expect(mock.snapshots).toHaveLength(1);
    expect(mock.updates).toHaveLength(1);
    expect(mock.versions).toHaveLength(1);
    expect(mock.versions[0].name).toBe("v1");

    const materialized = await materializeDoc(doc.id, {}, mock.client);
    expect(materialized).toEqual(plate);
  });

  it("appendPlateUpdate stores an update and advances latestContentHash", async () => {
    const mock = makeMockPrisma();
    const v1 = [{ type: "p", children: [{ text: "one" }] }];
    const v2 = [{ type: "p", children: [{ text: "two" }] }];
    const doc = await createDocWithInitialPlate(
      { scope: "MASTER", targetType: "lesson", targetId: "l2", plate: v1 },
      mock.client,
    );
    const result = await appendPlateUpdate(
      { docId: doc.id, plate: v2, kind: "HUMAN", authorId: "u1" },
      mock.client,
    );
    expect(result.noop).toBe(false);
    expect(await materializeDoc(doc.id, {}, mock.client)).toEqual(v2);
  });

  it("appendPlateUpdate is a no-op if content hash is unchanged", async () => {
    const mock = makeMockPrisma();
    const plate = [{ type: "p", children: [{ text: "same" }] }];
    const doc = await createDocWithInitialPlate(
      { scope: "MASTER", targetType: "lesson", targetId: "l3", plate },
      mock.client,
    );
    const updatesBefore = mock.updates.length;
    const result = await appendPlateUpdate(
      { docId: doc.id, plate, kind: "HUMAN", authorId: "u1" },
      mock.client,
    );
    expect(result.noop).toBe(true);
    expect(mock.updates).toHaveLength(updatesBefore);
  });

  it("tagVersion creates a named pointer materializable back to the tagged state", async () => {
    const mock = makeMockPrisma();
    const v1 = [{ type: "p", children: [{ text: "v1" }] }];
    const v2 = [{ type: "p", children: [{ text: "v2" }] }];
    const doc = await createDocWithInitialPlate(
      { scope: "MASTER", targetType: "lesson", targetId: "l4", plate: v1 },
      mock.client,
    );
    const tag = await tagVersion({ docId: doc.id, name: "custom-v1" }, mock.client);
    await appendPlateUpdate(
      { docId: doc.id, plate: v2, kind: "HUMAN", authorId: "u" },
      mock.client,
    );
    expect(await materializeDoc(doc.id, { versionId: tag.id }, mock.client)).toEqual(v1);
    expect(await materializeDoc(doc.id, {}, mock.client)).toEqual(v2);
  });

  it("forkDoc creates a child doc seeded from parent state; diverges on edit", async () => {
    const mock = makeMockPrisma();
    const plate = [{ type: "p", children: [{ text: "base" }] }];
    const master = await createDocWithInitialPlate(
      { scope: "MASTER", targetType: "lesson", targetId: "l5", plate },
      mock.client,
    );
    const fork = await forkDoc(
      { parentDocId: master.id, scope: "CLASS", targetType: "lesson", targetId: "cl5" },
      mock.client,
    );
    expect(fork.parentDocId).toBe(master.id);
    expect(await materializeDoc(fork.id, {}, mock.client)).toEqual(plate);

    const forkV2 = [{ type: "p", children: [{ text: "fork-edit" }] }];
    await appendPlateUpdate(
      { docId: fork.id, plate: forkV2, kind: "HUMAN", authorId: "teacher" },
      mock.client,
    );
    expect(await materializeDoc(master.id, {}, mock.client)).toEqual(plate);
    expect(await materializeDoc(fork.id, {}, mock.client)).toEqual(forkV2);
  });

  it("createBranch seeds the branch from the current main state", async () => {
    const mock = makeMockPrisma();
    const plate = [{ type: "p", children: [{ text: "main" }] }];
    const doc = await createDocWithInitialPlate(
      { scope: "MASTER", targetType: "lesson", targetId: "l6", plate },
      mock.client,
    );
    const branch = await createBranch({ docId: doc.id, name: "experiment" }, mock.client);
    expect(branch.name).toBe("experiment");
    expect(branch.status).toBe("OPEN");
    expect(await materializeDoc(doc.id, { branchId: branch.id }, mock.client)).toEqual(
      plate,
    );
  });

  it("createBranch can fork from a named version instead of current head", async () => {
    const mock = makeMockPrisma();
    const v1 = [{ type: "p", children: [{ text: "v1" }] }];
    const v2 = [{ type: "p", children: [{ text: "v2" }] }];
    const doc = await createDocWithInitialPlate(
      { scope: "MASTER", targetType: "lesson", targetId: "l7", plate: v1 },
      mock.client,
    );
    const version = await tagVersion({ docId: doc.id, name: "checkpoint" }, mock.client);
    await appendPlateUpdate(
      { docId: doc.id, plate: v2, kind: "HUMAN", authorId: "u1" },
      mock.client,
    );

    const branch = await createBranch(
      { docId: doc.id, name: "from-version", forkedAtVersion: version.id },
      mock.client,
    );

    expect(await materializeDoc(doc.id, {}, mock.client)).toEqual(v2);
    expect(await materializeDoc(doc.id, { branchId: branch.id }, mock.client)).toEqual(v1);
  });
});
