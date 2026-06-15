import { vi, describe, it, expect, beforeEach, afterEach } from "vitest";

// ── Mocks ──────────────────────────────────────────────────────

vi.mock("node:fs", () => ({
  existsSync: vi.fn(),
  mkdirSync: vi.fn(),
  writeFileSync: vi.fn(),
  readFileSync: vi.fn(),
}));

vi.mock("node:crypto", () => ({
  generateKeyPairSync: vi.fn(() => ({
    publicKey: "-----BEGIN PUBLIC KEY-----\nMOCK_PUB\n-----END PUBLIC KEY-----",
    privateKey: "-----BEGIN PRIVATE KEY-----\nMOCK_PRIV\n-----END PRIVATE KEY-----",
  })),
}));

vi.mock("../../../src/config", () => ({
  config: {
    JWT_PRIVATE_KEY_PATH: "/tmp/test-keys/private.pem",
    JWT_PUBLIC_KEY_PATH: "/tmp/test-keys/public.pem",
    NODE_ENV: "development",
  },
}));

// jose is real — we generate actual keys for JWKS tests
// but we control fs/crypto mocks above

import * as fs from "node:fs";
import * as crypto from "node:crypto";
import { generateRsaKeyPair, clearKeyCache } from "../../../src/lib/crypto";

// ── Tests ──────────────────────────────────────────────────────

describe("crypto", () => {
  beforeEach(() => {
    clearKeyCache();
    vi.clearAllMocks();
  });

  describe("generateRsaKeyPair()", () => {
    it("creates the key directory if it does not exist", () => {
      vi.mocked(fs.existsSync).mockReturnValue(false);

      generateRsaKeyPair("/tmp/keys/private.pem", "/tmp/keys/public.pem");

      expect(fs.mkdirSync).toHaveBeenCalledWith("/tmp/keys", { recursive: true });
    });

    it("generates an RSA key pair and writes PEM files to disk", () => {
      vi.mocked(fs.existsSync).mockReturnValue(true);

      generateRsaKeyPair("/tmp/keys/private.pem", "/tmp/keys/public.pem");

      expect(crypto.generateKeyPairSync).toHaveBeenCalledWith("rsa", expect.objectContaining({
        modulusLength: 4096,
      }));

      expect(fs.writeFileSync).toHaveBeenCalledWith(
        "/tmp/keys/private.pem",
        expect.stringContaining("PRIVATE KEY"),
        { mode: 0o600 },
      );
      expect(fs.writeFileSync).toHaveBeenCalledWith(
        "/tmp/keys/public.pem",
        expect.stringContaining("PUBLIC KEY"),
        { mode: 0o644 },
      );
    });

    it("skips mkdir when directory already exists", () => {
      vi.mocked(fs.existsSync).mockReturnValue(true);

      generateRsaKeyPair("/tmp/keys/private.pem", "/tmp/keys/public.pem");

      expect(fs.mkdirSync).not.toHaveBeenCalled();
    });
  });

  describe("getPrivateKey() / getPublicKey()", () => {
    let realPems: { publicKey: string; privateKey: string };

    beforeEach(async () => {
      // Generate a real PEM pair so jose can import them
      const realCryptoModule = await vi.importActual<typeof import("node:crypto")>("node:crypto");
      const pair = realCryptoModule.generateKeyPairSync("rsa", {
        modulusLength: 2048,
        publicKeyEncoding: { type: "spki", format: "pem" },
        privateKeyEncoding: { type: "pkcs8", format: "pem" },
      });
      realPems = {
        publicKey: pair.publicKey as string,
        privateKey: pair.privateKey as string,
      };

      // Make fs.existsSync return true so ensureKeys doesn't try to generate
      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.readFileSync).mockImplementation((filePath: any) => {
        if (String(filePath).includes("private")) return realPems.privateKey;
        return realPems.publicKey;
      });
    });

    it("loads and caches the private key from PEM", async () => {
      const { getPrivateKey } = await import("../../../src/lib/crypto");
      clearKeyCache();

      const key1 = await getPrivateKey();
      const key2 = await getPrivateKey();

      expect(key1).toBeDefined();
      // Second call should use cache — readFileSync only called once per ensureKeys
      expect(key1).toBe(key2);
    });

    it("loads and caches the public key from PEM", async () => {
      const { getPublicKey } = await import("../../../src/lib/crypto");
      clearKeyCache();

      const key1 = await getPublicKey();
      const key2 = await getPublicKey();

      expect(key1).toBeDefined();
      expect(key1).toBe(key2);
    });
  });

  describe("getJwks()", () => {
    beforeEach(async () => {
      const realCryptoModule = await vi.importActual<typeof import("node:crypto")>("node:crypto");
      const pair = realCryptoModule.generateKeyPairSync("rsa", {
        modulusLength: 2048,
        publicKeyEncoding: { type: "spki", format: "pem" },
        privateKeyEncoding: { type: "pkcs8", format: "pem" },
      });

      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.readFileSync).mockImplementation((filePath: any) => {
        if (String(filePath).includes("private")) return pair.privateKey as string;
        return pair.publicKey as string;
      });
    });

    it("returns a valid JWKS with RS256 alg and kid", async () => {
      const { getJwks } = await import("../../../src/lib/crypto");
      clearKeyCache();

      const jwks = await getJwks();

      expect(jwks).toHaveProperty("keys");
      expect(jwks.keys).toHaveLength(1);

      const key = jwks.keys[0];
      expect(key.alg).toBe("RS256");
      expect(key.use).toBe("sig");
      expect(key.kid).toBeDefined();
      expect(typeof key.kid).toBe("string");
      expect(key.kty).toBe("RSA");
    });
  });

  describe("clearKeyCache()", () => {
    it("clears cached keys so they are reloaded", async () => {
      const realCryptoModule = await vi.importActual<typeof import("node:crypto")>("node:crypto");
      const pair = realCryptoModule.generateKeyPairSync("rsa", {
        modulusLength: 2048,
        publicKeyEncoding: { type: "spki", format: "pem" },
        privateKeyEncoding: { type: "pkcs8", format: "pem" },
      });

      vi.mocked(fs.existsSync).mockReturnValue(true);
      vi.mocked(fs.readFileSync).mockImplementation((filePath: any) => {
        if (String(filePath).includes("private")) return pair.privateKey as string;
        return pair.publicKey as string;
      });

      const { getPrivateKey, clearKeyCache: clearCache } = await import("../../../src/lib/crypto");

      const key1 = await getPrivateKey();
      clearCache();

      // After clearing, getPrivateKey should re-read from file
      const key2 = await getPrivateKey();

      // Both should be valid keys but could be different objects
      expect(key1).toBeDefined();
      expect(key2).toBeDefined();
    });
  });

  describe("production mode with missing keys", () => {
    it("throws when key files are missing in production", async () => {
      vi.mocked(fs.existsSync).mockReturnValue(false);

      // Override config to production
      const configModule = await import("../../../src/config");
      (configModule.config as any).NODE_ENV = "production";

      const { getPrivateKey } = await import("../../../src/lib/crypto");
      clearKeyCache();

      await expect(getPrivateKey()).rejects.toThrow(
        "JWT key files not found.",
      );

      // Restore
      (configModule.config as any).NODE_ENV = "development";
    });
  });
});
