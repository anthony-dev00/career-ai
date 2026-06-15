import Dexie, { type Table } from "dexie";
import {
  dehydrate,
  hydrate,
  type DehydratedState,
  type QueryClient,
} from "@tanstack/react-query";

import { isAdminQueryKey } from "@/lib/admin/api/query-keys";

const ADMIN_CACHE_ID = "admin-query-cache";
const ADMIN_CACHE_TTL_MS = 60 * 60_000;
const ADMIN_CACHE_VERSION = 2;

type PersistedAdminQueryCacheRecord = {
  id: string;
  state: DehydratedState;
  updatedAt: string;
  version: number;
};

class AdminQueryCacheDatabase extends Dexie {
  queryCaches!: Table<PersistedAdminQueryCacheRecord, string>;

  constructor() {
    super("thorne-admin-query-cache");

    this.version(1).stores({
      queryCaches: "id, updatedAt, version",
    });
  }
}

let adminCacheDb: AdminQueryCacheDatabase | null = null;

function getAdminCacheDb() {
  if (typeof window === "undefined") {
    return null;
  }

  adminCacheDb ??= new AdminQueryCacheDatabase();
  return adminCacheDb;
}

function buildAdminDehydratedState(queryClient: QueryClient) {
  return dehydrate(queryClient, {
    shouldDehydrateQuery: (query) =>
      isAdminQueryKey(query.queryKey) && query.state.status === "success",
  });
}

export async function restoreAdminQueryCache(queryClient: QueryClient) {
  const db = getAdminCacheDb();
  if (!db) {
    return false;
  }

  let persisted: PersistedAdminQueryCacheRecord | undefined;
  try {
    persisted = await db.queryCaches.get(ADMIN_CACHE_ID);
  } catch {
    return false;
  }

  if (!persisted) {
    return false;
  }

  const updatedAt = new Date(persisted.updatedAt).getTime();
  if (
    persisted.version !== ADMIN_CACHE_VERSION ||
    !Number.isFinite(updatedAt) ||
    Date.now() - updatedAt > ADMIN_CACHE_TTL_MS
  ) {
    try {
      await db.queryCaches.delete(ADMIN_CACHE_ID);
    } catch {
      // Ignore IndexedDB cleanup failures.
    }
    return false;
  }

  try {
    hydrate(queryClient, persisted.state);
    return true;
  } catch {
    try {
      await db.queryCaches.delete(ADMIN_CACHE_ID);
    } catch {
      // Ignore IndexedDB cleanup failures.
    }
    return false;
  }
}

export async function persistAdminQueryCache(queryClient: QueryClient) {
  const db = getAdminCacheDb();
  if (!db) {
    return;
  }

  const state = buildAdminDehydratedState(queryClient);
  if (state.queries.length === 0 && state.mutations.length === 0) {
    try {
      await db.queryCaches.delete(ADMIN_CACHE_ID);
    } catch {
      // Ignore IndexedDB cleanup failures.
    }
    return;
  }

  try {
    await db.queryCaches.put({
      id: ADMIN_CACHE_ID,
      state,
      updatedAt: new Date().toISOString(),
      version: ADMIN_CACHE_VERSION,
    });
  } catch {
    // Ignore IndexedDB write failures.
  }
}
