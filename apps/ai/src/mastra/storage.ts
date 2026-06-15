import { PostgresStore } from "@mastra/pg";

const DEFAULT_MASTRA_DATABASE_MAX_CONNECTIONS = 7;

const mastraDatabaseUrl = process.env.MASTRA_DATABASE_URL;
const mastraDatabaseSchema = process.env.MASTRA_DATABASE_SCHEMA?.trim();
const mastraDatabaseMaxConnectionsRaw =
  process.env.MASTRA_DATABASE_MAX_CONNECTIONS?.trim();

if (!mastraDatabaseUrl) {
  throw new Error(
    "MASTRA_DATABASE_URL is required for Mastra Postgres storage.",
  );
}

const mastraDatabaseMaxConnections = (() => {
  if (!mastraDatabaseMaxConnectionsRaw) {
    return DEFAULT_MASTRA_DATABASE_MAX_CONNECTIONS;
  }
  const parsed = Number.parseInt(mastraDatabaseMaxConnectionsRaw, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(
      `MASTRA_DATABASE_MAX_CONNECTIONS must be a positive integer. Received "${mastraDatabaseMaxConnectionsRaw}".`,
    );
  }
  return parsed;
})();

const storageConfig: {
  id: string;
  connectionString: string;
  schemaName?: string;
  max?: number;
} = {
  id: "storage",
  connectionString: mastraDatabaseUrl,
};

if (mastraDatabaseSchema) {
  storageConfig.schemaName = mastraDatabaseSchema;
}

storageConfig.max = mastraDatabaseMaxConnections;

export const mastraStorage = new PostgresStore(storageConfig);
