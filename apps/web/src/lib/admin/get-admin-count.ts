import { logger } from "@/lib/logger";
import { prisma } from "@/lib/prisma";

export async function getAdminCount(): Promise<number | null> {
  try {
    return await prisma.user.count({ where: { role: "admin" } });
  } catch (error) {
    logger.warn(
      { error: String(error) },
      "[admin/auth] Unable to load admin count; rendering auth page without redirect",
    );
    return null;
  }
}
