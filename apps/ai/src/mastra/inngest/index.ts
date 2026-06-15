import { realtimeMiddleware } from "@inngest/realtime/middleware";
import { Inngest } from "inngest";

const isDev = process.env.NODE_ENV !== "production";
const inngestEventKey = process.env.INNGEST_EVENT_KEY;
const inngestEnv = process.env.INNGEST_ENV;
const inngestBaseUrl = isDev
  ? process.env.INNGEST_DEV_URL ?? "http://localhost:8288"
  : process.env.INNGEST_BASE_URL;

if (!isDev && !inngestEventKey) {
  throw new Error(
    "INNGEST_EVENT_KEY is required in production to send events to Inngest Cloud."
  );
}

const inngestConfig: ConstructorParameters<typeof Inngest>[0] = {
  id: "mastra",
  middleware: [realtimeMiddleware() as any],
};

if (isDev) inngestConfig.isDev = true;
if (inngestBaseUrl) inngestConfig.baseUrl = inngestBaseUrl;
if (inngestEventKey) inngestConfig.eventKey = inngestEventKey;
if (inngestEnv) inngestConfig.env = inngestEnv;

export const inngest = new Inngest(inngestConfig);
