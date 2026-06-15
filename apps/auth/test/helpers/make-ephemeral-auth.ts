import { betterAuth, type BetterAuthPlugin } from "better-auth";
import { adapter } from "../../src/lib/better-auth-adapter";

/**
 * Build a minimal, ephemeral better-auth instance dedicated to plugin tests.
 *
 * The production instance in `src/lib/better-auth.ts` wires JWT + organization
 * + future SSO/admin plugins, which makes test setup heavier than necessary
 * for plugin-focused assertions. This helper trims the surface to just
 * email+password so each plugin's hook behavior can be asserted against a
 * known-narrow context.
 *
 * Schema matches better-auth's defaults — `user`, `session`, `account`,
 * `verification` — so no `modelName` remap is needed.
 */
export function makeEphemeralAuth(plugins: BetterAuthPlugin[] = []) {
  return betterAuth({
    database: adapter,
    // 32+ chars — matches the literal test secret in
    // vitest.integration.config.ts; required by better-auth and intentionally
    // different from a real secret.
    secret: "test-better-auth-secret-0123456789abcdef",
    baseURL: "http://localhost:4000",
    basePath: "/api/auth",
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: false,
      minPasswordLength: 8,
    },
    user: { modelName: "user" },
    plugins,
  });
}
