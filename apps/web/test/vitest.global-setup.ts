/**
 * Global setup/teardown for Vitest.
 *
 * Vitest 2.x keeps internal Vite transform-server file handles and timers
 * open after all tests finish, which causes a "close timed out" warning.
 * The handles are framework-internal (unknown stack traces) and cannot be
 * cleaned up from test code.
 *
 * This teardown hook runs once all test suites complete and forces a clean
 * exit so the stale Vite server handles don't block the process.
 */
export async function teardown() {
  process.exit(process.exitCode ?? 0);
}
