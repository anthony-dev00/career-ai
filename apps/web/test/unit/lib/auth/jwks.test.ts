import { describe, it, expect, vi, beforeAll } from "vitest";
import * as jose from "jose";

// Generate a test RSA keypair for tests
let privateKey: jose.KeyLike;
let publicKey: jose.KeyLike;
let kid: string;

beforeAll(async () => {
  const pair = await jose.generateKeyPair("RS256");
  privateKey = pair.privateKey;
  publicKey = pair.publicKey;
  kid = "test-kid-1";
});

async function signTestToken(
  payload: Record<string, unknown>,
  options?: { expiresIn?: string; algorithm?: string },
) {
  const builder = new jose.SignJWT(payload)
    .setProtectedHeader({ alg: options?.algorithm ?? "RS256", kid })
    .setSubject(payload.sub as string)
    .setIssuedAt()
    .setIssuer("http://localhost:4000")
    .setAudience("thorneai");

  if (options?.expiresIn) {
    builder.setExpirationTime(options.expiresIn);
  } else {
    builder.setExpirationTime("30m");
  }

  return builder.sign(privateKey);
}

// Mock the JWKS endpoint
vi.stubEnv("AUTH_APP_URL", "http://localhost:4000");

// We mock createRemoteJWKSet to return our test public key
vi.mock("jose", async (importOriginal) => {
  const actual = await importOriginal<typeof jose>();
  return {
    ...actual,
    createRemoteJWKSet: () => {
      // Return a function that resolves the test public key for any header
      return async () => publicKey;
    },
  };
});

const { verifyAccessToken } = await import("@/lib/auth/jwks");

describe("verifyAccessToken", () => {
  it("returns decoded payload for a valid RS256 token", async () => {
    const token = await signTestToken({
      sub: "user_1",
      email: "test@example.com",
      name: "Test User",
      organizationId: "org_1",
      organizationRole: "STUDENT",
    });

    const result = await verifyAccessToken(token);
    expect(result).toMatchObject({
      sub: "user_1",
      email: "test@example.com",
      name: "Test User",
      organizationId: "org_1",
      organizationRole: "STUDENT",
    });
  });

  it("returns null for an expired token", async () => {
    const token = await signTestToken(
      { sub: "user_1", email: "test@example.com" },
      { expiresIn: "-2m" },
    );

    const result = await verifyAccessToken(token);
    expect(result).toBeNull();
  });

  it("returns null for a malformed token", async () => {
    const result = await verifyAccessToken("not.a.valid.token");
    expect(result).toBeNull();
  });
});
