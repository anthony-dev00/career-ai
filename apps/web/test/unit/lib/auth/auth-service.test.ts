import { describe, it, expect } from "vitest";

// auth-service.ts only exports the error classes used by routes to surface
// a clean 503 when an upstream better-auth call fails.

import {
  AuthServiceError,
  AuthServiceUnavailableError,
} from "@/lib/auth/auth-service";

describe("AuthServiceError", () => {
  it("retains the status code on the instance", () => {
    const err = new AuthServiceError("upstream failed", 502);
    expect(err.name).toBe("AuthServiceError");
    expect(err.statusCode).toBe(502);
    expect(err.message).toBe("upstream failed");
  });

  it("works without a status code", () => {
    const err = new AuthServiceError("upstream failed");
    expect(err.statusCode).toBeUndefined();
  });
});

describe("AuthServiceUnavailableError", () => {
  it("carries the canonical message", () => {
    const err = new AuthServiceUnavailableError();
    expect(err.name).toBe("AuthServiceUnavailableError");
    expect(err.message).toBe("Auth service unavailable");
  });
});
