import { betterAuth, type Auth } from "better-auth";
import { PostgresDialect } from "kysely";
import { Pool } from "pg";
import { MastraAuthBetterAuth } from "@mastra/auth-better-auth";

// Minimal better-auth instance for session verification only.
// Uses Kysely + pg instead of prismaAdapter so @prisma/client is never imported
// here — the Mastra CLI bundler cannot inline @prisma's WASM runtime files.
// Shares the same database and secret as apps/auth so sessions created there
// are readable by this instance. MastraAuthBetterAuth only calls
// auth.api.getSession() to verify bearer tokens, so no plugins are needed.
//
// Cast to Auth (base interface) because betterAuth<SpecificOptions>() is not
// assignable to Auth<BetterAuthOptions> due to generic invariance.
const auth = betterAuth({
  database: new PostgresDialect({
    pool: new Pool({ connectionString: process.env.DATABASE_URL! }),
  }),
  secret: process.env.BETTER_AUTH_SECRET!,
  baseURL: process.env.BETTER_AUTH_URL!,
}) as unknown as Auth;

export const mastraAuth = new MastraAuthBetterAuth({
  auth,
  // Only allow users with a verified email address — matches the session
  // contract enforced by apps/web.
  async authorizeUser(user) {
    return user?.user?.emailVerified === true;
  },
  // /api/inngest is authenticated by Inngest's own signing key.
  // /api/health is used by load-balancer probes and must remain unauthenticated.
  public: ["/api/inngest", "/api/inngest/*", "/api/health"],
});
