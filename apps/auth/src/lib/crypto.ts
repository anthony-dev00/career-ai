import * as crypto from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import { exportJWK, importSPKI, importPKCS8, calculateJwkThumbprint } from "jose";
import type { JWK, CryptoKey, KeyObject } from "jose";
import { config } from "../config";
import { logger } from "./logger";

type SigningKey = CryptoKey | KeyObject;

let cachedPrivateKey: SigningKey | null = null;
let cachedPublicKey: SigningKey | null = null;
let cachedJwks: { keys: JWK[] } | null = null;

/**
 * Generate an RSA key pair and write PEM files to disk.
 * Only used in development — production should pre-generate keys.
 */
export function generateRsaKeyPair(
  privateKeyPath: string,
  publicKeyPath: string,
): void {
  const dir = path.dirname(privateKeyPath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", {
    modulusLength: 4096,
    publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
  });

  fs.writeFileSync(privateKeyPath, privateKey, { mode: 0o600 });
  fs.writeFileSync(publicKeyPath, publicKey, { mode: 0o644 });
}

/**
 * Ensure RSA keys are available. Resolution order:
 *
 *   1. Inline env vars  JWT_PRIVATE_KEY / JWT_PUBLIC_KEY  (base64-encoded PEM)
 *      → preferred for containerised / PaaS deploys where secrets are injected
 *        as env vars (Railway, Fly.io, Render, Kubernetes secrets, etc.)
 *   2. File paths       JWT_PRIVATE_KEY_PATH / JWT_PUBLIC_KEY_PATH
 *      → default for bare-metal and development. Auto-generates a 4096-bit
 *        pair in development if the files don't exist. Hard-fails in production.
 *
 * Normalises PKCS#1 ("BEGIN RSA PRIVATE KEY") → PKCS#8 so jose's
 * `importPKCS8` always receives the expected format regardless of how the
 * key was generated (node crypto, openssl genrsa, etc.).
 */
function ensureKeys(): { privatePem: string; publicPem: string } {
  const {
    JWT_PRIVATE_KEY,
    JWT_PUBLIC_KEY,
    JWT_PRIVATE_KEY_PATH,
    JWT_PUBLIC_KEY_PATH,
    NODE_ENV,
  } = config;

  // Mode 1: inline PEM — no disk access needed.
  // Accepts raw PEM (starts with "-----BEGIN") or base64-encoded PEM for
  // platforms that can't handle multiline env vars cleanly.
  if (JWT_PRIVATE_KEY || JWT_PUBLIC_KEY) {
    if (!JWT_PRIVATE_KEY || !JWT_PUBLIC_KEY) {
      throw new Error(
        "JWT_PRIVATE_KEY and JWT_PUBLIC_KEY must both be set when using inline key mode.",
      );
    }

    const decodePem = (value: string): string =>
      value.trimStart().startsWith("-----")
        ? value
        : Buffer.from(value, "base64").toString("utf-8");

    const privatePemRaw = decodePem(JWT_PRIVATE_KEY);
    const publicPem = decodePem(JWT_PUBLIC_KEY);

    // Normalise PKCS#1 → PKCS#8 for jose compatibility.
    let privatePem = privatePemRaw;
    if (privatePem.includes("BEGIN RSA PRIVATE KEY")) {
      const keyObj = crypto.createPrivateKey(privatePem);
      privatePem = keyObj.export({ type: "pkcs8", format: "pem" }) as string;
    }
    return { privatePem, publicPem };
  }

  // Mode 2: file path.
  if (!fs.existsSync(JWT_PRIVATE_KEY_PATH) || !fs.existsSync(JWT_PUBLIC_KEY_PATH)) {
    if (NODE_ENV === "production") {
      throw new Error(
        "JWT key files not found. Set JWT_PRIVATE_KEY + JWT_PUBLIC_KEY env vars " +
        "(base64-encoded PEM) or mount key files at JWT_PRIVATE_KEY_PATH / JWT_PUBLIC_KEY_PATH.",
      );
    }

    logger.info("Generating RSA key pair for development");
    generateRsaKeyPair(JWT_PRIVATE_KEY_PATH, JWT_PUBLIC_KEY_PATH);
  }

  let privatePem = fs.readFileSync(JWT_PRIVATE_KEY_PATH, "utf-8");
  const publicPem = fs.readFileSync(JWT_PUBLIC_KEY_PATH, "utf-8");

  // Normalise PKCS#1 ("BEGIN RSA PRIVATE KEY") → PKCS#8 ("BEGIN PRIVATE KEY")
  // so `importPKCS8` from jose always works regardless of how the key was generated.
  if (privatePem.includes("BEGIN RSA PRIVATE KEY")) {
    const keyObj = crypto.createPrivateKey(privatePem);
    privatePem = keyObj.export({ type: "pkcs8", format: "pem" }) as string;
  }

  return { privatePem, publicPem };
}

/**
 * Get the RSA private key for JWT signing.
 */
export async function getPrivateKey(): Promise<SigningKey> {
  if (cachedPrivateKey) return cachedPrivateKey;

  const { privatePem } = ensureKeys();
  cachedPrivateKey = await importPKCS8(privatePem, "RS256");
  return cachedPrivateKey;
}

/**
 * Get the RSA public key for JWT verification.
 */
export async function getPublicKey(): Promise<SigningKey> {
  if (cachedPublicKey) return cachedPublicKey;

  const { publicPem } = ensureKeys();
  cachedPublicKey = await importSPKI(publicPem, "RS256");
  return cachedPublicKey;
}

/**
 * Get the JWKS (JSON Web Key Set) for the /.well-known/jwks.json endpoint.
 * Includes the public key in JWK format with a thumbprint-based kid.
 */
export async function getJwks(): Promise<{ keys: JWK[] }> {
  if (cachedJwks) return cachedJwks;

  const publicKey = await getPublicKey();
  const jwk = await exportJWK(publicKey);

  jwk.alg = "RS256";
  jwk.use = "sig";
  jwk.kid = await calculateJwkThumbprint(jwk, "sha256");

  cachedJwks = { keys: [jwk] };
  logger.info({ kid: jwk.kid }, "JWKS built");
  return cachedJwks;
}

/**
 * Get the key ID (kid) for the current signing key.
 */
export async function getKeyId(): Promise<string> {
  const jwks = await getJwks();
  const kid = jwks.keys[0]?.kid;
  if (!kid) {
    throw new Error("JWKS missing keys or kid — ensure getJwks() has been called");
  }
  return kid;
}

/**
 * Clear cached keys (useful for testing / key rotation).
 */
export function clearKeyCache(): void {
  cachedPrivateKey = null;
  cachedPublicKey = null;
  cachedJwks = null;
}
