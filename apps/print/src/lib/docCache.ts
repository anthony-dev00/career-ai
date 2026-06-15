import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

type CacheEntry = {
  doc: unknown;
  expiresAt: number;
};

const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_DIR = join(tmpdir(), "thorneai-print-doc-cache");

const cache = new Map<string, CacheEntry>();

function ensureCacheDir() {
  mkdirSync(CACHE_DIR, { recursive: true });
}

function getCacheFilePath(id: string) {
  return join(CACHE_DIR, `${id}.json`);
}

function writeToDisk(id: string, entry: CacheEntry) {
  ensureCacheDir();
  writeFileSync(getCacheFilePath(id), JSON.stringify(entry), "utf-8");
}

function deleteFromDisk(id: string) {
  try {
    rmSync(getCacheFilePath(id), { force: true });
  } catch {
    // best-effort cleanup only
  }
}

function readFromDisk(id: string): CacheEntry | null {
  try {
    ensureCacheDir();
    const raw = readFileSync(getCacheFilePath(id), "utf-8");
    const parsed = JSON.parse(raw) as CacheEntry;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof parsed.expiresAt !== "number" ||
      !("doc" in parsed)
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function cleanupExpiredEntries() {
  const now = Date.now();
  for (const [key, entry] of cache.entries()) {
    if (entry.expiresAt <= now) {
      cache.delete(key);
      deleteFromDisk(key);
    }
  }
}

export function putDocInCache(doc: unknown, ttlMs = CACHE_TTL_MS): string {
  cleanupExpiredEntries();
  const id = randomUUID();
  cache.set(id, {
    doc,
    expiresAt: Date.now() + ttlMs,
  });
  writeToDisk(id, {
    doc,
    expiresAt: Date.now() + ttlMs,
  });
  return id;
}

export function getDocFromCache(id: string): unknown | null {
  cleanupExpiredEntries();
  const entry = cache.get(id);
  if (!entry) {
    return null;
  }
  if (entry.expiresAt <= Date.now()) {
    cache.delete(id);
    deleteFromDisk(id);
    return null;
  }
  return entry.doc;
}

export function getDocFromCacheWithDiskFallback(id: string): unknown | null {
  const inMemory = getDocFromCache(id);
  if (inMemory !== null) {
    return inMemory;
  }

  const diskEntry = readFromDisk(id);
  if (!diskEntry) {
    return null;
  }

  if (diskEntry.expiresAt <= Date.now()) {
    deleteFromDisk(id);
    return null;
  }

  cache.set(id, diskEntry);
  return diskEntry.doc;
}
