/**
 * Re-exports the shared clone utility from @thorneai/db, pre-bound
 * to the web-app's prisma client for call-site convenience.
 */
import {
  cloneTemplateToClass as baseClone,
  type CloneResult,
} from "@thorneai/db/curriculum/clone";

import { prisma } from "@/lib/prisma";

export {
  CloneTemplateToClassError,
  cloneTemplateToClassErrorCodes,
  isCloneTemplateToClassError,
  type CloneResult,
  type CloneTemplateToClassErrorCode,
} from "@thorneai/db/curriculum/clone";

/**
 * Clone a curriculum template into a class, using the web-app prisma client.
 * Signature is unchanged from the original so existing call-sites just work.
 */
export function cloneTemplateToClass(
  templateId: string,
  classId: string,
  grade?: number,
): Promise<CloneResult> {
  return baseClone(prisma, templateId, classId, grade);
}
