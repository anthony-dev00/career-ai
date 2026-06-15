import { Inngest } from "inngest";

import { logger } from "@/lib/logger";

const isDev = process.env.NODE_ENV !== "production";
const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build";
let missingSigningKeyWarningLogged = false;

const inngestBaseUrl = isDev
  ? process.env.INNGEST_BASE_URL ?? process.env.INNGEST_DEV_URL ?? "http://localhost:8288"
  : process.env.INNGEST_BASE_URL;

const inngestEventKey = process.env.INNGEST_EVENT_KEY;
const inngestEnv = process.env.INNGEST_ENV;
const inngestSigningKey = process.env.INNGEST_SIGNING_KEY;

if (!isDev && !isBuildPhase && !inngestSigningKey && !missingSigningKeyWarningLogged) {
  missingSigningKeyWarningLogged = true;
  logger.warn("[inngest] INNGEST_SIGNING_KEY is not set. Realtime token generation will fail in production.");
}

const inngestConfig: ConstructorParameters<typeof Inngest>[0] = {
  id: "thorneai-web",
};

if (inngestBaseUrl) inngestConfig.baseUrl = inngestBaseUrl;
if (inngestEventKey) inngestConfig.eventKey = inngestEventKey;
if (inngestEnv) inngestConfig.env = inngestEnv;

export const inngestClient = new Inngest(inngestConfig);
