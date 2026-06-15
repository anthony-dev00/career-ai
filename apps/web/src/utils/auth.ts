import { getSessionFromCookies, type AuthSession } from "@/lib/auth";
import { logger } from "@/lib/logger";

/**
 * Retrieves authenticated user details from NextAuth session
 */
export async function getUser(): Promise<{
  userId: string | null;
  email: string | null;
  session: AuthSession | null;
}> {
  try {
    const session = await getSessionFromCookies("user");

    return {
      userId: session?.user?.id ?? null,
      email: session?.user?.email ?? null,
      session: session ?? null,
    };
  } catch (error) {
    logger.error({ error: String(error) }, "Error checking session");
    return { userId: null, email: null, session: null };
  }
}
