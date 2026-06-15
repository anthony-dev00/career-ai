/**
 * Refreshes `career_data` rows from BLS wage/growth series and O*NET occupation details.
 * Used after search returns DB-backed results so the UI can show live metrics.
 */
import type { Prisma } from "@thorneai/db";

import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/cache";

import { getBLSService } from "./service/bls";
import { getONetService } from "./service/onet";
import { isValidBlsCode, isValidOnetCode, onetCodeToBls } from "./soc-mapping";
import type { ONetEducationResponse } from "./types/onet";

const DEFAULT_MIN_HOURS_BETWEEN_SYNC = 48;

export function isCareerEnrichmentConfigured(): boolean {
  return Boolean(
    process.env.BLS_API_KEY?.trim() && process.env.ONET_API_KEY?.trim(),
  );
}

function minHoursBetweenSync(): number {
  const raw = process.env.CAREER_ENRICH_MIN_HOURS;
  if (raw == null || raw === "") return DEFAULT_MIN_HOURS_BETWEEN_SYNC;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_MIN_HOURS_BETWEEN_SYNC;
}

function needsEnrichment(row: {
  medianSalary: number | null;
  growthOutlook: string | null;
  skillImportance: unknown | null;
  educationDist: unknown | null;
  employment: number | null;
  lastSyncedAt: Date;
}): boolean {
  if (
    row.medianSalary == null ||
    row.growthOutlook == null ||
    row.skillImportance == null ||
    row.educationDist == null ||
    row.employment == null
  )
    return true;
  const hours =
    (Date.now() - row.lastSyncedAt.getTime()) / (1000 * 60 * 60);
  return hours >= minHoursBetweenSync();
}

function growthOutlookLabel(
  growthPercent: number | null,
  brightOutlook: boolean,
): string | null {
  if (brightOutlook) {
    return "Bright Outlook — strong job growth expected";
  }
  if (growthPercent == null) return null;
  if (growthPercent >= 8) return "Much faster than average";
  if (growthPercent >= 3) return "Faster than average";
  if (growthPercent <= -3) return "Decline or much slower than average";
  if (growthPercent < 0) return "Slower than average";
  return "About as fast as average";
}

function pickEducationTypical(
  edu: ONetEducationResponse | null,
  blsTypical: string | null,
): string | null {
  if (edu?.response?.length) {
    const sorted = [...edu.response].sort(
      (a, b) =>
        (b.percentage_of_respondents ?? 0) -
        (a.percentage_of_respondents ?? 0),
    );
    const top = sorted[0]?.title?.trim();
    if (top) return top;
  }
  return blsTypical?.trim() ?? null;
}

function buildEducationRequirements(
  edu: ONetEducationResponse | null,
): Prisma.InputJsonValue | undefined {
  if (!edu?.response?.length) return undefined;
  const sorted = [...edu.response].sort(
    (a, b) =>
      (b.percentage_of_respondents ?? 0) -
      (a.percentage_of_respondents ?? 0),
  );
  const top = sorted[0];
  const second = sorted[1];
  return {
    minimum: top?.title ?? "",
    recommended: second?.title ?? top?.title ?? "",
    helpful:
      sorted
        .slice(2, 5)
        .map((x) => x.title)
        .filter(Boolean)
        .join("; ") || "",
  };
}

function topSkillNames(
  skills: { name: string; importance?: number }[] | null,
  limit: number,
): string[] {
  if (!skills?.length) return [];
  return [...skills]
    .sort((a, b) => (b.importance ?? 0) - (a.importance ?? 0))
    .slice(0, limit)
    .map((s) => s.name)
    .filter(Boolean);
}

function buildSkillImportance(
  skills: { name: string; importance?: number }[] | null,
  limit: number,
): Prisma.InputJsonValue | undefined {
  if (!skills?.length) return undefined;
  const top = [...skills]
    .sort((a, b) => (b.importance ?? 0) - (a.importance ?? 0))
    .slice(0, limit)
    .filter((s) => s.name);
  if (top.length === 0) return undefined;
  return top.map((s) => ({ name: s.name, importance: Math.round(s.importance ?? 0) }));
}

function buildEducationDist(
  edu: ONetEducationResponse | null,
): Prisma.InputJsonValue | undefined {
  if (!edu?.response?.length) return undefined;
  const entries = [...edu.response]
    .filter((e) => (e.percentage_of_respondents ?? 0) > 0)
    .sort((a, b) => (b.percentage_of_respondents ?? 0) - (a.percentage_of_respondents ?? 0))
    .slice(0, 6)
    .map((e) => ({ title: e.title, pct: Math.round(e.percentage_of_respondents ?? 0) }));
  if (entries.length < 2) return undefined;
  return entries;
}

/**
 * Upserts live BLS + O*NET fields for the given O*NET codes. Skips codes that
 * are missing, invalid, or were synced recently unless salary/outlook is empty.
 *
 * @returns O*NET codes that received a successful DB update.
 */
export async function enrichCareerDataByOnetCodes(
  onetCodes: string[],
): Promise<{ updated: string[] }> {
  const unique = [
    ...new Set(
      onetCodes.map((c) => c.trim()).filter((c) => c && isValidOnetCode(c)),
    ),
  ];

  if (unique.length === 0) {
    return { updated: [] };
  }

  if (!isCareerEnrichmentConfigured()) {
    logger.info(
      {},
      "[career-enrichment] Skipping — BLS_API_KEY or ONET_API_KEY not set",
    );
    return { updated: [] };
  }

  const rows = await prisma.careerData.findMany({
    where: { onetCode: { in: unique } },
    select: {
      onetCode: true,
      blsCode: true,
      title: true,
      description: true,
      cluster: true,
      keySkills: true,
      dayInTheLife: true,
      texasSpecific: true,
      medianSalary: true,
      growthOutlook: true,
      skillImportance: true,
      educationDist: true,
      employment: true,
      lastSyncedAt: true,
    },
  });

  const byOnet = new Map(rows.map((r) => [r.onetCode!, r]));
  const toProcess = unique.filter((code) => {
    const row = byOnet.get(code);
    if (!row) return false;
    return needsEnrichment(row);
  });

  if (toProcess.length === 0) {
    return { updated: [] };
  }

  const bls = getBLSService();
  const onet = getONetService();
  const updated: string[] = [];

  const concurrency = 3;
  for (let i = 0; i < toProcess.length; i += concurrency) {
    const chunk = toProcess.slice(i, i + concurrency);
    await Promise.all(
      chunk.map(async (onetCode) => {
        const row = byOnet.get(onetCode)!;
        const blsCode =
          row.blsCode && isValidBlsCode(row.blsCode)
            ? row.blsCode
            : onetCodeToBls(onetCode);

        if (!isValidBlsCode(blsCode)) {
          logger.warn({ onetCode, blsCode }, "[career-enrichment] Invalid BLS code");
          return;
        }

        // Deduplication lock — prevents multiple concurrent requests from
        // hitting BLS/O*NET for the same code simultaneously (stampede).
        // SETNX returns null if the key already exists (lock held).
        const lockKey = `career-enrich-lock:${onetCode}`;
        const acquired = await redis.set(lockKey, "1", "EX", 300, "NX");
        if (!acquired) {
          logger.info({ onetCode }, "[career-enrichment] Lock held by another request, skipping");
          return;
        }

        try {
          const [detailSettled, skillsSettled, eduSettled, wageSettled, growthSettled] =
            await Promise.allSettled([
              onet.getOccupationDetails(onetCode),
              onet.getSkills(onetCode),
              onet.getEducationRequirements(onetCode),
              bls.getWageData(blsCode),
              bls.getGrowthData(blsCode),
            ]);

          const detail =
            detailSettled.status === "fulfilled" ? detailSettled.value : null;
          const skills =
            skillsSettled.status === "fulfilled" ? skillsSettled.value : null;
          const edu =
            eduSettled.status === "fulfilled" ? eduSettled.value : null;
          const wage =
            wageSettled.status === "fulfilled" ? wageSettled.value : null;
          const growth =
            growthSettled.status === "fulfilled" ? growthSettled.value : null;

          if (detailSettled.status === "rejected") {
            logger.warn(
              { onetCode, err: String(detailSettled.reason) },
              "[career-enrichment] O*NET occupation details failed",
            );
          }
          if (wageSettled.status === "rejected") {
            logger.warn(
              { blsCode, err: String(wageSettled.reason) },
              "[career-enrichment] BLS wages failed",
            );
          }
          if (growthSettled.status === "rejected") {
            logger.warn(
              { blsCode, err: String(growthSettled.reason) },
              "[career-enrichment] BLS growth failed",
            );
          }

          const bright =
            Boolean(detail?.tags && (detail.tags as { bright_outlook?: boolean }).bright_outlook);

          const title = detail?.title?.trim() || row.title;
          const description = detail?.description?.trim() || row.description;

          const medianSalary = wage?.medianSalary ?? undefined;
          const salaryRangeJson: Prisma.InputJsonValue | undefined =
            wage &&
            (wage.salaryRange.p10 != null ||
              wage.salaryRange.median != null ||
              wage.salaryRange.p90 != null)
              ? {
                  low: wage.salaryRange.p10 ?? wage.medianSalary,
                  high: wage.salaryRange.p90 ?? wage.medianSalary,
                  entry: wage.salaryRange.p25 ?? wage.salaryRange.p10,
                  median: wage.salaryRange.median ?? wage.medianSalary,
                  ...(wage.salaryRange.p75 != null ? { p75: wage.salaryRange.p75 } : {}),
                }
              : undefined;

          const growthPercent = growth?.growthPercent ?? undefined;
          const growthOutlook = growthOutlookLabel(
            growth?.growthPercent ?? null,
            bright,
          );

          const educationTypical = pickEducationTypical(
            edu,
            growth?.educationTypical ?? null,
          );
          const educationRequirements = buildEducationRequirements(edu);

          const newSkills = topSkillNames(skills, 12);
          const keySkills =
            newSkills.length > 0 ? newSkills : row.keySkills;
          const skillImportanceJson = buildSkillImportance(skills, 12);
          const educationDistJson = buildEducationDist(edu);
          const employment = wage?.employment ?? undefined;

          const hasAnyMetric =
            medianSalary != null ||
            growthOutlook != null ||
            growthPercent != null ||
            educationTypical != null ||
            salaryRangeJson != null;

          if (!hasAnyMetric && !detail) {
            return;
          }

          try {
            await prisma.careerData.update({
              where: { onetCode },
              data: {
                blsCode,
                title,
                description,
                ...(medianSalary != null ? { medianSalary } : {}),
                ...(salaryRangeJson != null ? { salaryRange: salaryRangeJson } : {}),
                ...(growthOutlook != null ? { growthOutlook } : {}),
                ...(growthPercent !== undefined && growthPercent !== null
                  ? { growthPercent }
                  : {}),
                ...(educationTypical != null ? { educationTypical } : {}),
                ...(educationRequirements != null
                  ? { educationRequirements }
                  : {}),
                keySkills,
                ...(skillImportanceJson != null ? { skillImportance: skillImportanceJson } : {}),
                ...(educationDistJson != null ? { educationDist: educationDistJson } : {}),
                ...(employment != null ? { employment } : {}),
                lastSyncedAt: new Date(),
              },
            });
            updated.push(onetCode);
          } catch (err) {
            logger.error(
              { onetCode, err: String(err) },
              "[career-enrichment] Prisma update failed",
            );
          }
        } finally {
          await redis.del(lockKey);
        }
      }),
    );
  }

  return { updated };
}
