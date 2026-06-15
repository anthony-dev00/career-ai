"use server";

import { revalidatePath } from "next/cache";
import { MastraClient } from "@mastra/client-js";
import { Prisma } from "@thorneai/db";

import {
  appendPlateUpdate,
  createBranch,
  materializeDoc,
  materializeBranchSelection,
  tagVersion,
} from "@thorneai/db";
import { validatePlateTree } from "@thorneai/plate-validator";

import { requireAdminPermission } from "@/lib/admin/rbac/require-permission";
import { PERMISSIONS } from "@/lib/admin/rbac/constants";
import { prisma } from "@/lib/prisma";
import { logger } from "@/lib/logger";
import { markdownToPlateJson } from "@/lib/curriculum/markdown-to-plate";

const CURRICULUM_LESSON_WRITER_AGENT_ID = "curriculumLessonWriterAgent";

/** Upper bound for a single regen call. Past this the LLM is stuck or
 *  degraded; fail fast and let the admin retry. */
const MASTRA_REGEN_TIMEOUT_MS = 60_000;

/** Max retries for the branch-name unique-violation race. In practice we
 *  never expect to collide past the first retry, but guard against the
 *  worst case of many admins clicking in the same second. */
const BRANCH_NAME_MAX_RETRIES = 5;

function resolveMastraBaseUrl() {
  return process.env.AI_SERVER_URL ?? process.env.MASTRA_BASE_URL ?? null;
}

function buildRegenSystemPrompt(grade: number) {
  return [
    "You are a curriculum content writer for career-readiness education.",
    `Write a single lesson in GitHub-flavored markdown for grade ${grade}.`,
    "Use the following required H2 sections in this exact order:",
    "## Introduction",
    "## Key Concepts",
    "## Vocabulary Spotlight",
    "## Activity",
    "## Real-World Connection",
    "## Summary",
    "",
    "Return ONLY the markdown — no commentary, no code fences.",
  ].join("\n");
}

function buildRegenUserPrompt(input: {
  title: string;
  objective: string | null;
  teksCode: string | null;
  teksObjective: string | null;
  vocabulary: string[];
  authorPrompt: string;
}) {
  const vocabLine = input.vocabulary.length
    ? `Required vocabulary to weave in: ${input.vocabulary.join(", ")}.`
    : "";
  return [
    `Lesson title: ${input.title}`,
    input.objective ? `Objective: ${input.objective}` : "",
    input.teksCode ? `TEKS code: ${input.teksCode}` : "",
    input.teksObjective ? `TEKS objective: ${input.teksObjective}` : "",
    vocabLine,
    "",
    "Additional instruction from the editor:",
    input.authorPrompt,
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Wrap an admin server action with CURRICULUM_MANAGE permission enforcement.
 * `requireAdminPermission` throws on unauthorized; we convert that back into
 * the discriminated result shape each action returns so callers get a
 * predictable `{ ok: false, error: "unauthorized" | "forbidden" }`.
 */
async function requireCurriculumManage(): Promise<
  { ok: true; adminId: string } | { ok: false; error: string }
> {
  try {
    const ctx = await requireAdminPermission(PERMISSIONS.CURRICULUM_MANAGE);
    return { ok: true, adminId: ctx.adminId };
  } catch (err) {
    if (err instanceof Error) {
      if (err.message === "UNAUTHORIZED") return { ok: false, error: "unauthorized" };
      if (err.message === "FORBIDDEN") return { ok: false, error: "forbidden" };
    }
    logger.error({ err }, "[curriculum-admin] permission check failed");
    return { ok: false, error: "auth_error" };
  }
}

export interface RewindResult {
  ok: boolean;
  error?: string;
  updateId?: string;
}

export async function rewindDoc(
  docId: string,
  versionId: string,
  reason: string,
): Promise<RewindResult> {
  const auth = await requireCurriculumManage();
  if (!auth.ok) return { ok: false, error: auth.error };

  const trimmed = reason.trim();
  if (trimmed.length < 10) {
    return { ok: false, error: "reason_too_short" };
  }

  const version = await prisma.curriculumDocVersion.findUnique({
    where: { id: versionId },
    select: { id: true, name: true, docId: true, branchId: true },
  });
  if (!version) {
    return { ok: false, error: "version_not_found" };
  }
  if (version.docId !== docId) {
    // Distinct error so logs show "wrong doc" vs "never existed".
    return { ok: false, error: "version_doc_mismatch" };
  }

  const rewoundPlate = await materializeDoc(docId, { versionId });

  const result = await appendPlateUpdate({
    docId,
    plate: rewoundPlate as unknown[],
    kind: "SYSTEM",
    authorId: auth.adminId,
    summary: `FORCE-REWIND to version '${version.name}'. Reason: ${trimmed}`,
  });

  logger.warn(
    {
      docId,
      versionId,
      versionName: version.name,
      adminId: auth.adminId,
      reason: trimmed,
      updateId: result.updateId,
      noop: result.noop,
    },
    "[curriculum-admin:rewind]",
  );

  revalidatePath(`/admin/curriculum/docs/${docId}`);

  return { ok: true, updateId: result.updateId };
}

export interface StartBranchResult {
  ok: boolean;
  error?: string;
  branchId?: string;
  branchName?: string;
}

/**
 * Layer 3 "AI wholesale regen" entry point: create a named branch off
 * the current doc state.
 *
 * Branch naming uses a monotonic counter scanned out of existing
 * `regen-YYYY-MM-DD-*` branches for the doc. Because that scan is a
 * read-modify-write, concurrent callers can race and both pick the same
 * counter value; we rely on the `(docId, name)` unique index to detect
 * the collision and retry with the next counter. Retries are capped
 * at `BRANCH_NAME_MAX_RETRIES` so a runaway caller can't burn a cycle.
 */
export async function startRegenerationBranch(
  docId: string,
  reason: string,
): Promise<StartBranchResult> {
  const auth = await requireCurriculumManage();
  if (!auth.ok) return { ok: false, error: auth.error };

  const trimmed = reason.trim();
  if (trimmed.length < 10) {
    return { ok: false, error: "reason_too_short" };
  }

  const doc = await prisma.curriculumDoc.findUnique({
    where: { id: docId },
    select: { id: true },
  });
  if (!doc) return { ok: false, error: "doc_not_found" };

  const today = new Date().toISOString().slice(0, 10);

  for (let attempt = 0; attempt < BRANCH_NAME_MAX_RETRIES; attempt++) {
    const existing = await prisma.curriculumDocBranch.count({
      where: { docId, name: { startsWith: `regen-${today}` } },
    });
    const branchName = `regen-${today}-${existing + 1 + attempt}`;
    try {
      const branch = await createBranch({ docId, name: branchName });

      logger.warn(
        {
          docId,
          branchId: branch.id,
          branchName,
          adminId: auth.adminId,
          reason: trimmed,
          attempt,
        },
        "[curriculum-admin:regen-branch-start]",
      );

      revalidatePath(`/admin/curriculum/docs/${docId}`);
      return { ok: true, branchId: branch.id, branchName };
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        // Unique constraint violation on (docId, name) — another admin
        // raced us to this name. Retry with a fresh count + attempt bump.
        continue;
      }
      throw err;
    }
  }

  logger.error(
    { docId, adminId: auth.adminId },
    "[curriculum-admin:regen-branch-start] exceeded retry budget",
  );
  return { ok: false, error: "branch_name_conflict_retry_exhausted" };
}

export interface MergeBranchResult {
  ok: boolean;
  error?: string;
  updateId?: string;
}

/**
 * Merge an OPEN regen branch back into main: materializes the branch's
 * current state and appends it as an AI_WHOLESALE update on main. Marks
 * the branch MERGED. Audit-logged.
 *
 * Non-destructive — the branch's updates remain in the DB as history.
 */
export async function mergeBranchToMain(
  docId: string,
  branchId: string,
  note: string,
): Promise<MergeBranchResult> {
  const auth = await requireCurriculumManage();
  if (!auth.ok) return { ok: false, error: auth.error };

  const branch = await prisma.curriculumDocBranch.findUnique({
    where: { id: branchId },
    select: { id: true, docId: true, name: true, status: true },
  });
  if (!branch || branch.docId !== docId) {
    return { ok: false, error: "branch_not_found" };
  }
  if (branch.status !== "OPEN") {
    return { ok: false, error: `branch_${branch.status.toLowerCase()}` };
  }

  const branchPlate = await materializeDoc(docId, { branchId });

  const result = await appendPlateUpdate({
    docId,
    plate: branchPlate as unknown[],
    kind: "AI_WHOLESALE",
    authorId: auth.adminId,
    summary: `MERGE branch '${branch.name}'${note.trim() ? `: ${note.trim().slice(0, 500)}` : ""}`,
  });

  // Auto-tag the post-merge state as a named version so the admin can
  // compare/rewind to exactly what got merged. Spec §9.2: every
  // AI_WHOLESALE merge auto-creates a version.
  let mergedVersionId: string | undefined;
  try {
    const mergedVersion = await tagVersion({
      docId,
      name: `merged-${branch.name}`,
      authorId: auth.adminId,
      summary: `Auto-tag: merge of branch '${branch.name}'`,
    });
    mergedVersionId = mergedVersion.id;
  } catch (err) {
    // Merge still succeeded; tag failure is non-fatal. A duplicate
    // name (re-merging the same branch) hits P2002 — ignore.
    if (
      !(
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      )
    ) {
      logger.warn(
        { docId, branchId, err },
        "[curriculum-admin:branch-merge] auto-tag failed (merge still applied)",
      );
    }
  }

  await prisma.curriculumDocBranch.update({
    where: { id: branchId },
    data: {
      status: "MERGED",
      mergedAt: new Date(),
      mergedIntoId: result.updateId ?? null,
    },
  });

  logger.warn(
    {
      docId,
      branchId,
      branchName: branch.name,
      adminId: auth.adminId,
      note: note.trim(),
      updateId: result.updateId,
      mergedVersionId,
    },
    "[curriculum-admin:branch-merge]",
  );

  revalidatePath(`/admin/curriculum/docs/${docId}`);
  return { ok: true, updateId: result.updateId };
}

export interface CherryPickMergeResult {
  ok: boolean;
  error?: string;
  updateId?: string;
  includedUpdateIds?: string[];
}

/**
 * Selective merge: apply only the chosen branch updates onto main.
 * The admin reviews the branch's timeline (see doc inspector →
 * Timeline panel filtered by branch) and checks the ones they want;
 * unchecked updates stay on the branch, branch becomes MERGED.
 *
 * Implementation: materialize `main snapshot + main updates +
 * selected branch updates` via materializeBranchSelection, then
 * append the resulting plate as one AI_WHOLESALE update on main.
 * Yjs CRDT converges regardless of which subset is picked — the
 * resulting main state is equivalent to having only those selected
 * updates applied on top of main.
 */
export async function cherryPickMergeBranchToMain(
  docId: string,
  branchId: string,
  updateIds: string[],
  note: string,
): Promise<CherryPickMergeResult> {
  const auth = await requireCurriculumManage();
  if (!auth.ok) return { ok: false, error: auth.error };

  if (updateIds.length === 0) {
    return { ok: false, error: "no_updates_selected" };
  }

  const branch = await prisma.curriculumDocBranch.findUnique({
    where: { id: branchId },
    select: { id: true, docId: true, name: true, status: true },
  });
  if (!branch || branch.docId !== docId) {
    return { ok: false, error: "branch_not_found" };
  }
  if (branch.status !== "OPEN") {
    return { ok: false, error: `branch_${branch.status.toLowerCase()}` };
  }

  // Validate every updateId actually belongs to this branch — prevents
  // a client from smuggling IDs from another doc or branch via the RPC.
  const selected = await prisma.curriculumDocUpdate.findMany({
    where: { id: { in: updateIds }, docId, branchId },
    select: { id: true },
  });
  if (selected.length !== updateIds.length) {
    return { ok: false, error: "update_ids_invalid" };
  }

  const plate = await materializeBranchSelection({
    docId,
    branchId,
    updateIds,
  });

  const result = await appendPlateUpdate({
    docId,
    plate: plate as unknown[],
    kind: "AI_WHOLESALE",
    authorId: auth.adminId,
    summary:
      `CHERRY-PICK merge of ${updateIds.length} updates from '${branch.name}'` +
      (note.trim() ? `: ${note.trim().slice(0, 400)}` : ""),
  });

  // Auto-tag the resulting main state.
  try {
    await tagVersion({
      docId,
      name: `cherry-pick-${branch.name}`,
      authorId: auth.adminId,
      summary: `Auto-tag: cherry-pick merge (${updateIds.length} updates)`,
    });
  } catch (err) {
    if (
      !(
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      )
    ) {
      logger.warn(
        { docId, branchId, err },
        "[curriculum-admin:branch-cherry-pick] auto-tag failed (merge still applied)",
      );
    }
  }

  await prisma.curriculumDocBranch.update({
    where: { id: branchId },
    data: {
      status: "MERGED",
      mergedAt: new Date(),
      mergedIntoId: result.updateId ?? null,
    },
  });

  logger.warn(
    {
      docId,
      branchId,
      branchName: branch.name,
      adminId: auth.adminId,
      note: note.trim(),
      updateId: result.updateId,
      includedCount: updateIds.length,
    },
    "[curriculum-admin:branch-cherry-pick]",
  );

  revalidatePath(`/admin/curriculum/docs/${docId}`);
  return {
    ok: true,
    updateId: result.updateId,
    includedUpdateIds: updateIds,
  };
}

export interface AbandonBranchResult {
  ok: boolean;
  error?: string;
}

export async function abandonBranch(
  docId: string,
  branchId: string,
  note: string,
): Promise<AbandonBranchResult> {
  const auth = await requireCurriculumManage();
  if (!auth.ok) return { ok: false, error: auth.error };

  const branch = await prisma.curriculumDocBranch.findUnique({
    where: { id: branchId },
    select: { id: true, docId: true, name: true, status: true },
  });
  if (!branch || branch.docId !== docId) {
    return { ok: false, error: "branch_not_found" };
  }
  if (branch.status !== "OPEN") {
    return { ok: false, error: `branch_${branch.status.toLowerCase()}` };
  }

  await prisma.curriculumDocBranch.update({
    where: { id: branchId },
    data: { status: "ABANDONED" },
  });

  logger.warn(
    {
      docId,
      branchId,
      branchName: branch.name,
      adminId: auth.adminId,
      note: note.trim(),
    },
    "[curriculum-admin:branch-abandon]",
  );

  revalidatePath(`/admin/curriculum/docs/${docId}`);
  return { ok: true };
}

export interface RunBranchRegenResult {
  ok: boolean;
  error?: string;
  updateId?: string;
}

/**
 * Layer 3 — run the AI regeneration pipeline against a branch.
 *
 * Invokes the curriculum lesson-writer Mastra agent via @mastra/client-js
 * using the lesson's stored metadata plus the admin's additional
 * instruction. Converts markdown to Plate, validates, appends
 * AI_WHOLESALE on the branch (main untouched).
 *
 * Hard timeout: `MASTRA_REGEN_TIMEOUT_MS`. Validator failures return a
 * generic user-facing message; the detailed error list goes only to
 * logs so the allowlist internals aren't leaked through the response.
 */
export async function runRegenerationOnBranch(
  docId: string,
  branchId: string,
  prompt: string,
): Promise<RunBranchRegenResult> {
  const auth = await requireCurriculumManage();
  if (!auth.ok) return { ok: false, error: auth.error };

  const trimmed = prompt.trim();
  if (trimmed.length < 3) {
    return { ok: false, error: "prompt_too_short" };
  }

  const baseUrl = resolveMastraBaseUrl();
  if (!baseUrl) {
    return {
      ok: false,
      error: "ai_server_not_configured",
    };
  }

  const branch = await prisma.curriculumDocBranch.findUnique({
    where: { id: branchId },
    select: { id: true, docId: true, status: true, name: true },
  });
  if (!branch || branch.docId !== docId) {
    return { ok: false, error: "branch_not_found" };
  }
  if (branch.status !== "OPEN") {
    return { ok: false, error: `branch_${branch.status.toLowerCase()}` };
  }

  const doc = await prisma.curriculumDoc.findUnique({
    where: { id: docId },
    select: { targetType: true, targetId: true },
  });
  if (!doc) return { ok: false, error: "doc_not_found" };
  if (doc.targetType !== "lesson") {
    return { ok: false, error: "unsupported_target_type" };
  }

  const lesson = await prisma.curriculumLesson.findUnique({
    where: { id: doc.targetId },
    select: {
      title: true,
      objective: true,
      grade: true,
      teksCode: true,
      teksObjective: true,
      vocabulary: true,
    },
  });
  if (!lesson) return { ok: false, error: "lesson_not_found" };

  const startedAt = Date.now();
  let markdown: string;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), MASTRA_REGEN_TIMEOUT_MS);
  try {
    const client = new MastraClient({
      baseUrl: baseUrl.replace(/\/+$/, ""),
      apiPrefix: "/api",
    });
    const agent = client.getAgent(CURRICULUM_LESSON_WRITER_AGENT_ID);
    const userPrompt = buildRegenUserPrompt({
      ...lesson,
      authorPrompt: trimmed,
    });
    const response = await Promise.race([
      agent.generate(userPrompt, {
        instructions: buildRegenSystemPrompt(lesson.grade),
      }),
      new Promise<never>((_, reject) => {
        abort.signal.addEventListener("abort", () =>
          reject(new Error("mastra_agent_timeout")),
        );
      }),
    ]);
    const body = response as { text?: string } | null;
    markdown = (body?.text ?? "").trim();
    if (!markdown) {
      return { ok: false, error: "empty_llm_response" };
    }
  } catch (err) {
    const isTimeout = err instanceof Error && err.message === "mastra_agent_timeout";
    logger.error(
      { docId, branchId, err, isTimeout },
      "[curriculum-admin:branch-regen] mastra agent call failed",
    );
    return {
      ok: false,
      error: isTimeout ? "mastra_agent_timeout" : "mastra_agent_error",
    };
  } finally {
    clearTimeout(timer);
  }

  let plate: unknown[];
  try {
    plate = markdownToPlateJson(markdown);
  } catch (err) {
    logger.error(
      { docId, branchId, err },
      "[curriculum-admin:branch-regen] markdown→plate conversion failed",
    );
    return { ok: false, error: "convert_failed" };
  }

  const validation = validatePlateTree(plate);
  if (!validation.ok) {
    logger.warn(
      {
        docId,
        branchId,
        errorCount: validation.errors.length,
        firstErrors: validation.errors.slice(0, 5),
      },
      "[curriculum-admin:branch-regen] validator rejected LLM output",
    );
    // Don't leak allowlist internals in the user-facing error.
    return { ok: false, error: "llm_output_invalid" };
  }

  const appendResult = await appendPlateUpdate({
    docId,
    branchId,
    plate,
    kind: "AI_WHOLESALE",
    authorId: auth.adminId,
    summary: `AI regen on '${branch.name}': ${trimmed.slice(0, 300)}`,
  });

  const latencyMs = Date.now() - startedAt;
  logger.warn(
    {
      docId,
      branchId,
      branchName: branch.name,
      adminId: auth.adminId,
      prompt: trimmed,
      updateId: appendResult.updateId,
      markdownLen: markdown.length,
      latencyMs,
    },
    "[curriculum-admin:branch-regen]",
  );

  revalidatePath(`/admin/curriculum/docs/${docId}`);
  return { ok: true, updateId: appendResult.updateId };
}

export interface TagVersionResult {
  ok: boolean;
  error?: string;
  versionId?: string;
}

/**
 * Tag the doc's current state (main branch) with a human-readable name.
 * Zero-copy — stores the current state vector, not the tree.
 *
 * Error handling: Prisma unique-constraint violations (duplicate name
 * on same doc+branch) are mapped to `name_taken`; other failures get a
 * generic `tag_failed` so we don't leak internal column names to the
 * UI.
 */
export async function tagDocVersion(
  docId: string,
  name: string,
  summary: string,
): Promise<TagVersionResult> {
  const auth = await requireCurriculumManage();
  if (!auth.ok) return { ok: false, error: auth.error };

  const trimmedName = name.trim();
  if (trimmedName.length < 1 || trimmedName.length > 80) {
    return { ok: false, error: "invalid_name" };
  }
  if (!/^[A-Za-z0-9._-]+$/.test(trimmedName)) {
    return { ok: false, error: "invalid_name_chars" };
  }

  const doc = await prisma.curriculumDoc.findUnique({
    where: { id: docId },
    select: { id: true },
  });
  if (!doc) return { ok: false, error: "doc_not_found" };

  try {
    const version = await tagVersion({
      docId,
      name: trimmedName,
      authorId: auth.adminId,
      summary: summary.trim() || undefined,
    });

    logger.info(
      {
        docId,
        versionId: version.id,
        name: trimmedName,
        adminId: auth.adminId,
        summary: summary.trim(),
      },
      "[curriculum-admin:tag-version]",
    );

    revalidatePath(`/admin/curriculum/docs/${docId}`);
    return { ok: true, versionId: version.id };
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return { ok: false, error: "name_taken" };
    }
    logger.error(
      { docId, name: trimmedName, err },
      "[curriculum-admin:tag-version] failed",
    );
    return { ok: false, error: "tag_failed" };
  }
}

export interface RenameVersionResult {
  ok: boolean;
  error?: string;
}

/**
 * Rename an existing `CurriculumDocVersion`. Zero-cost operation — no
 * history rewrite, just updates the `name` column on a pointer row.
 *
 * Shares the same validation rules as `tagDocVersion`:
 *   - length 1..80
 *   - [A-Za-z0-9._-] only
 *   - unique per (docId, branchId) — duplicates map to `name_taken`
 */
export async function renameDocVersion(
  docId: string,
  versionId: string,
  newName: string,
): Promise<RenameVersionResult> {
  const auth = await requireCurriculumManage();
  if (!auth.ok) return { ok: false, error: auth.error };

  const trimmed = newName.trim();
  if (trimmed.length < 1 || trimmed.length > 80) {
    return { ok: false, error: "invalid_name" };
  }
  if (!/^[A-Za-z0-9._-]+$/.test(trimmed)) {
    return { ok: false, error: "invalid_name_chars" };
  }

  const version = await prisma.curriculumDocVersion.findUnique({
    where: { id: versionId },
    select: { id: true, docId: true, name: true },
  });
  if (!version || version.docId !== docId) {
    return { ok: false, error: "version_not_found" };
  }
  if (version.name === trimmed) {
    // No-op rename — return ok without touching the row.
    return { ok: true };
  }

  try {
    await prisma.curriculumDocVersion.update({
      where: { id: versionId },
      data: { name: trimmed },
    });
    logger.info(
      {
        docId,
        versionId,
        from: version.name,
        to: trimmed,
        adminId: auth.adminId,
      },
      "[curriculum-admin:rename-version]",
    );
    revalidatePath(`/admin/curriculum/docs/${docId}`);
    return { ok: true };
  } catch (err) {
    if (
      err instanceof Prisma.PrismaClientKnownRequestError &&
      err.code === "P2002"
    ) {
      return { ok: false, error: "name_taken" };
    }
    logger.error(
      { docId, versionId, newName: trimmed, err },
      "[curriculum-admin:rename-version] failed",
    );
    return { ok: false, error: "rename_failed" };
  }
}
