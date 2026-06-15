// Searches for fresh images for each career cluster and job role, upserts to Pinecone, saves to data.json.
// Skips all cache/Pinecone lookups so every cluster and role gets a unique image.

import path from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import * as dotenv from "dotenv";

import {
  CAREER_CLUSTERS,
  CAREER_CLUSTER_ROLES,
  CLUSTER_IMAGES,
  type CareerCluster,
} from "../../src/types/simulations/data";

dotenv.config({ path: "../../.env" });

const OUTPUT_FILE = path.resolve(
  process.cwd(),
  "app/public/work-sim-images/data.json",
);

const CLUSTER_QUERY_SUFFIX =
  process.env.WORK_SIM_CLUSTER_QUERY_SUFFIX ?? "career field photo";

const ROLE_QUERY_SUFFIX =
  process.env.WORK_SIM_ROLE_QUERY_SUFFIX ?? "on the job photo";

const parsedTopK = Number(process.env.WORK_SIM_IMAGE_TOP_K ?? "1");
const TOP_K = Number.isInteger(parsedTopK) && parsedTopK > 0 ? parsedTopK : 1;

const EMBEDDING_DIMENSION = 1024;
const IMAGE_QUERY_MODEL = "gpt-4.1-nano";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// -- Types --

type JobRoleImage = { name: string; image: string | null };
type ClusterImageRecord = { image: string | null; job_roles: JobRoleImage[] };
type OutputRecord = Record<CareerCluster, ClusterImageRecord>;

type ExternalImageRecord = {
  id: string;
  url: string;
  description: string;
  source: "brave" | "unsplash";
};

// -- Dynamic imports (path aliases only resolve at runtime) --

async function loadDeps() {
  const [
    braveModule,
    unsplashModule,
    embedModule,
    openaiModule,
    pineconeModule,
  ] = await Promise.all([
    import("../../src/lib/brave"),
    import("../../src/lib/unsplash"),
    import("../../src/lib/embed"),
    import("../../src/lib/openai"),
    import("../../src/lib/pinecone"),
  ]);

  return {
    searchBraveImages: braveModule.searchBraveImages,
    searchUnsplash: unsplashModule.searchUnsplash,
    embedText: embedModule.embedText,
    getOpenAIClient: openaiModule.getOpenAIClient,
    getPineconeIndex: pineconeModule.getPineconeIndex,
  };
}

type Deps = Awaited<ReturnType<typeof loadDeps>>;

// -- Env check --

function checkRequiredEnvVars() {
  const required = [
    "OPENAI_API_KEY",
    "REDIS_URL",
    "PINECONE_API_KEY",
    "PINECONE_INDEX_NAME",
  ];
  const missing = required.filter((key) => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing env vars: ${missing.join(", ")}`);
  }

  if (!process.env.BRAVE_SEARCH_API && !process.env.UNSPLASH_ACCESS_KEY) {
    console.warn("No BRAVE_SEARCH_API or UNSPLASH_ACCESS_KEY set.");
  }
}

// -- Rewrite query to a stock-photo-friendly search term --

async function rewriteQuery(deps: Deps, query: string): Promise<string> {
  const openai = deps.getOpenAIClient();
  if (!openai) return query;

  try {
    const response = await openai.responses.create({
      model: IMAGE_QUERY_MODEL,
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text: [
                "Rewrite this into a short, 2-4 word stock-photo-friendly search term.",
                "Avoid quotes or punctuation; prefer general workplace nouns.",
                `Query: ${query}`,
              ].join("\n"),
            },
          ],
        },
      ],
    });

    const candidate = response.output_text?.trim();
    if (!candidate) return query;
    const firstLine = candidate.split("\n")[0] ?? "";
    const unquoted = firstLine.replace(/^["'`]+|["'`]+$/g, "").trim();
    return unquoted || query;
  } catch (error) {
    console.error("  rewriteQuery failed, using original.", error);
    return query;
  }
}

// -- Embed + upsert to Pinecone (for the main app to use later) --

async function upsertToPinecone(
  deps: Deps,
  query: string,
  images: ExternalImageRecord[],
) {
  if (!query.trim() || !images.length) return;

  try {
    const vector = await deps.embedText(query, {
      dimensions: EMBEDDING_DIMENSION,
    });
    if (!vector) return;

    const pineconeIndex = deps.getPineconeIndex();
    const vectors = images.map((img) => ({
      id: `${img.source}-${img.id}`,
      values: vector,
      metadata: {
        url: img.url,
        description: img.description,
        source: img.source,
        query,
      },
    }));

    await pineconeIndex.upsert(vectors);
  } catch (error) {
    console.error(`  Pinecone upsert failed for "${query}":`, error);
  }
}

// -- Search Brave --

async function searchBrave(
  deps: Deps,
  query: string,
): Promise<{ source: "brave"; images: ExternalImageRecord[] } | null> {
  try {
    const results = await deps.searchBraveImages(query, Math.max(TOP_K, 5));
    if (!results.length) return null;

    const images: ExternalImageRecord[] = results
      .slice(0, TOP_K)
      .map((img) => ({
        id: img.id,
        url: img.url,
        description: img.description,
        source: "brave",
      }));

    return { source: "brave", images };
  } catch {
    return null;
  }
}

// -- Search Unsplash (fallback) --

async function searchUnsplashFallback(
  deps: Deps,
  query: string,
): Promise<{ source: "unsplash"; images: ExternalImageRecord[] } | null> {
  try {
    const results = await deps.searchUnsplash(query);
    if (!results.length) return null;

    const images: ExternalImageRecord[] = results
      .slice(0, TOP_K)
      .map((img) => ({
        id: img.id,
        url: img.url,
        description: img.description,
        source: "unsplash",
      }));

    return { source: "unsplash", images };
  } catch {
    return null;
  }
}

// -- Search for one image: Brave -> Unsplash -> null. Upserts result to Pinecone. --

async function searchForOneImage(
  deps: Deps,
  query: string,
): Promise<{ url: string; source: string } | null> {
  // 1 req/sec to avoid rate limits
  await sleep(1000);

  const rewritten = await rewriteQuery(deps, query);

  // Try Brave first
  const brave = await searchBrave(deps, rewritten);
  if (brave && brave.images.length > 0) {
    await upsertToPinecone(deps, query, brave.images);
    const img = brave.images[0]!;
    return { url: img.url, source: "brave" };
  }

  // Fall back to Unsplash
  const unsplash = await searchUnsplashFallback(deps, rewritten);
  if (unsplash && unsplash.images.length > 0) {
    await upsertToPinecone(deps, query, unsplash.images);
    const img = unsplash.images[0]!;
    return { url: img.url, source: "unsplash" };
  }

  return null;
}

// -- Main --

async function main() {
  checkRequiredEnvVars();
  const deps = await loadDeps();
  const output = {} as OutputRecord;

  for (const cluster of CAREER_CLUSTERS) {
    const roles = CAREER_CLUSTER_ROLES[cluster] ?? [];
    console.log(`\nCluster: "${cluster}" (${roles.length} roles)`);

    // Search for cluster image, fall back to hardcoded one
    const clusterQuery = `${cluster} ${CLUSTER_QUERY_SUFFIX}`.trim();
    const clusterResult = await searchForOneImage(deps, clusterQuery);
    let clusterImage = clusterResult?.url ?? CLUSTER_IMAGES[cluster] ?? null;
    if (clusterResult) {
      console.log(`  [${clusterResult.source}]: ${clusterResult.url}`);
    }

    const jobRoles: JobRoleImage[] = [];
    for (const role of roles) {
      const roleQuery = `${role} ${ROLE_QUERY_SUFFIX}`.trim();
      const result = await searchForOneImage(deps, roleQuery);
      if (result) {
        console.log(`  ${role}: [${result.source}]: ${result.url}`);
      } else {
        console.log(`  ${role}: missing`);
      }
      jobRoles.push({ name: role, image: result?.url ?? null });
    }

    output[cluster] = { image: clusterImage, job_roles: jobRoles };
  }

  await mkdir(path.dirname(OUTPUT_FILE), { recursive: true });
  await writeFile(OUTPUT_FILE, JSON.stringify(output, null, 2), "utf8");
  console.log(`\nSaved image map to ${OUTPUT_FILE}`);
}

main().catch((error) => {
  console.error("Image scraping failed:", error);
  process.exitCode = 1;
});
