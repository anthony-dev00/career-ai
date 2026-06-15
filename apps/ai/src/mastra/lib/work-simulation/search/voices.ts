import { ElevenLabsSimulationClient } from "../integrations/elevenlabs";
import type { ElevenLabsVoice } from "../types/elevenlabs";

export const DEFAULT_TTS_MODEL =
  process.env.ELEVENLABS_TTS_MODEL_ID ??
  process.env.NEXT_PUBLIC_ELEVENLABS_TTS_MODEL_ID ??
  "eleven_turbo_v2";

const elevenLabsClient = new ElevenLabsSimulationClient({
  apiKey: process.env.ELEVENLABS_API_KEY,
});

export interface VoiceCatalogEntry {
  voiceId: string;
  name: string;
  category?: string;
  previewUrl?: string | null;
  labels?: Record<string, string> | null;
}

interface VoiceCatalogState {
  entries: VoiceCatalogEntry[];
  fetchedAt: number;
}

const CATALOG_TTL_MS = 60 * 60 * 1000;

let catalogState: VoiceCatalogState | null = null;
let catalogPromise: Promise<VoiceCatalogEntry[]> | null = null;

function mapVoice(voice: ElevenLabsVoice): VoiceCatalogEntry | null {
  if (!voice?.voice_id) {
    return null;
  }

  return {
    voiceId: voice.voice_id,
    name: voice.name ?? voice.display_name ?? voice.voice_id,
    category: voice.category ?? undefined,
    previewUrl: voice.preview_url ?? undefined,
    labels: voice.labels ?? undefined,
  };
}

export async function fetchVoiceCatalog(options: {
  includeLegacy?: boolean;
  forceRefresh?: boolean;
} = {}) {
  const now = Date.now();
  if (
    catalogState &&
    now - catalogState.fetchedAt < CATALOG_TTL_MS &&
    !options.forceRefresh
  ) {
    return catalogState.entries;
  }

  if (!catalogPromise) {
    void options.includeLegacy;
    catalogPromise = elevenLabsClient
      .listVoices({ page_size: 50 })
      .then((response) => {
        const entries = (response.voices ?? [])
          .map((voice) => mapVoice(voice))
          .filter((entry): entry is VoiceCatalogEntry => entry !== null);

        catalogState = {
          entries,
          fetchedAt: Date.now(),
        };
        catalogPromise = null;

        return entries;
      })
      .catch((error) => {
        catalogPromise = null;
        throw error;
      });
  }

  try {
    return await catalogPromise;
  } catch {
    return catalogState?.entries ?? [];
  }
}

export async function listVoiceOptionsForTool(options: {
  limit?: number;
  includeLegacy?: boolean;
} = {}) {
  const catalog = await fetchVoiceCatalog({
    includeLegacy: options.includeLegacy,
  });

  const limit = options.limit ?? 25;
  return catalog.slice(0, limit).map((entry) => ({
    voiceId: entry.voiceId,
    name: entry.name,
    category: entry.category ?? "unknown",
    previewUrl: entry.previewUrl ?? null,
  }));
}

function shuffle<T>(input: T[]) {
  const array = [...input];

  for (let index = array.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [array[index], array[swapIndex]] = [array[swapIndex], array[index]];
  }

  return array;
}

export async function buildVoicePriorityList(preferred?: string | null) {
  const catalog = await fetchVoiceCatalog();
  const catalogSet = new Set(catalog.map((entry) => entry.voiceId));
  const priority: string[] = [];

  if (preferred && catalogSet.has(preferred)) {
    priority.push(preferred);
  }

  const pool = catalog.filter((entry) => {
    if (priority.includes(entry.voiceId)) {
      return false;
    }

    return (
      entry.category === "premade" ||
      entry.category === "professional" ||
      entry.category === "generated" ||
      entry.category === "created" ||
      !entry.category
    );
  });

  const fallbackList = pool.length ? pool : catalog;
  const randomized = shuffle(fallbackList);

  randomized.forEach((entry) => {
    if (!priority.includes(entry.voiceId)) {
      priority.push(entry.voiceId);
    }
  });

  return priority;
}

export async function selectVoiceForPersona(preferred?: string | null) {
  const catalog = await fetchVoiceCatalog();
  const catalogById = new Map(catalog.map((entry) => [entry.voiceId, entry]));
  const priority = await buildVoicePriorityList(preferred);

  for (const candidate of priority) {
    const entry = catalogById.get(candidate);
    if (!entry) {
      continue;
    }

    return {
      voiceId: entry.voiceId,
      modelId: DEFAULT_TTS_MODEL,
      name: entry.name,
      candidates: priority,
    };
  }

  return {
    voiceId: null,
    modelId: DEFAULT_TTS_MODEL,
    name: undefined,
    candidates: priority,
  };
}
