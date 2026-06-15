import { buildApp } from "../../src/server";
import type { FastifyInstance } from "fastify";

/**
 * Build a test Fastify app instance. Does NOT call listen().
 * Use app.inject() for E2E HTTP testing.
 */
export async function buildTestApp(): Promise<FastifyInstance> {
  const app = await buildApp();
  await app.ready();
  return app as FastifyInstance;
}
