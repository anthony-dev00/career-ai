import { Pinecone } from "@pinecone-database/pinecone";

const INTERACTION_INDEX_FALLBACK = "interaction-agents-v1";
const PDF_INDEX_FALLBACK = "pdf-embeddings";
const TEKS_INDEX_FALLBACK = "teks-standards-v1";

let pineconeClient: Pinecone | null = null;

function getPineconeClient(): Pinecone | null {
  const apiKey = process.env.PINECONE_API_KEY;
  if (!apiKey) {
    return null;
  }

  if (!pineconeClient) {
    pineconeClient = new Pinecone({ apiKey });
  }

  return pineconeClient;
}

function requirePineconeClient(): Pinecone {
  const client = getPineconeClient();
  if (!client) {
    throw new Error("PINECONE_API_KEY is not configured.");
  }
  return client;
}

export function getPineconeIndex() {
  const indexName = process.env.PINECONE_INDEX_NAME;
  if (!indexName) {
    throw new Error("PINECONE_INDEX_NAME is not configured.");
  }
  return requirePineconeClient().index(indexName);
}

export function getInteractionAgentIndex() {
  const indexName =
    process.env.PINECONE_INTERACTION_INDEX_NAME ?? INTERACTION_INDEX_FALLBACK;
  return requirePineconeClient().index(indexName);
}

export function getPdfEmbeddingsIndex() {
  const indexName =
    process.env.PINECONE_PDF_INDEX_NAME ?? PDF_INDEX_FALLBACK;
  return requirePineconeClient().index(indexName);
}

export function getTeksStandardsIndex() {
  const indexName =
    process.env.PINECONE_TEKS_INDEX_NAME ?? TEKS_INDEX_FALLBACK;
  return requirePineconeClient().index(indexName);
}
