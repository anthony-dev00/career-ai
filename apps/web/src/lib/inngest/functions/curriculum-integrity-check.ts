import { contentHashOfPlate, materializeDoc, prisma } from "@thorneai/db";

import { logger } from "@/lib/logger";

import { inngestClient } from "../client";

const BATCH_SIZE = 200;

/**
 * Nightly Curriculum Doc Integrity Checker.
 *
 * Walks every CurriculumDoc, replays its updates via materializeDoc, and
 * compares the canonical hash of the resulting Plate tree against the doc's
 * stored latestContentHash. If they diverge, an open
 * CurriculumDocIntegrityAlert is recorded (deduplicated per doc).
 */
export const curriculumIntegrityCheck = inngestClient.createFunction(
  {
    id: "curriculum-integrity-check",
    name: "Curriculum Doc Integrity Check",
  },
  { cron: "0 3 * * *" },
  async ({ step }) => {
    let checked = 0;
    let alertsOpened = 0;
    let alertsSkipped = 0;
    let cursor: string | null = null;
    let batchIndex = 0;

    // Paginate doc IDs by cursor to avoid loading everything at once.
    // Each step.run records progress so retries resume safely.
    type DocRow = { id: string; latestContentHash: string };

    while (true) {
      const currentCursor: string | null = cursor;
      const currentBatch = batchIndex;
      const batch: DocRow[] = await step.run(
        `fetch-doc-ids-batch-${currentBatch}`,
        async (): Promise<DocRow[]> => {
          const rows = await prisma.curriculumDoc.findMany({
            select: { id: true, latestContentHash: true },
            orderBy: { id: "asc" },
            take: BATCH_SIZE,
            ...(currentCursor
              ? { skip: 1, cursor: { id: currentCursor } }
              : {}),
          });
          return rows;
        },
      );

      if (batch.length === 0) {
        break;
      }

      // Process a whole batch inside ONE `step.run` to bound the number
      // of steps Inngest has to track. A per-doc step would explode the
      // step history at scale (thousands of docs = thousands of steps)
      // and hit platform limits; a per-batch step gives us the same
      // restart granularity as the outer pagination without the blow-up.
      // Trade-off: a retry re-materializes every doc in the failing
      // batch. With BATCH_SIZE=200 that's acceptable.
      const batchResult = await step.run(
        `check-docs-batch-${currentBatch}`,
        async () => {
          let batchChecked = 0;
          let batchAlertsOpened = 0;
          let batchAlertsSkipped = 0;
          for (const doc of batch) {
            const plate = await materializeDoc(doc.id);
            const actualHash = contentHashOfPlate(plate);
            batchChecked += 1;
            if (actualHash === doc.latestContentHash) continue;

            const updateCount = await prisma.curriculumDocUpdate.count({
              where: { docId: doc.id, branchId: null },
            });
            const existing =
              await prisma.curriculumDocIntegrityAlert.findFirst({
                where: { docId: doc.id, resolvedAt: null },
                select: { id: true },
              });
            if (existing) {
              batchAlertsSkipped += 1;
              continue;
            }
            await prisma.curriculumDocIntegrityAlert.create({
              data: {
                docId: doc.id,
                branchId: null,
                expectedHash: doc.latestContentHash,
                actualHash,
                updateCount,
              },
            });
            batchAlertsOpened += 1;
          }
          return {
            checked: batchChecked,
            alertsOpened: batchAlertsOpened,
            alertsSkipped: batchAlertsSkipped,
          };
        },
      );
      checked += batchResult.checked;
      alertsOpened += batchResult.alertsOpened;
      alertsSkipped += batchResult.alertsSkipped;

      if (batch.length < BATCH_SIZE) {
        break;
      }

      cursor = batch[batch.length - 1]?.id ?? null;
      batchIndex += 1;
      if (!cursor) break;
    }

    logger.info(
      `[curriculum-integrity] checked ${checked} docs, ${alertsOpened} alerts created, ${alertsSkipped} open alerts skipped`,
    );

    return {
      checked,
      alertsOpened,
      alertsSkipped,
    };
  },
);

export default curriculumIntegrityCheck;
