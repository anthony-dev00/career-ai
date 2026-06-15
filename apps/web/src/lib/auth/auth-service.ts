// Error classes for routes calling apps/auth. Callers talk to better-auth
// directly via the lib/auth/better-auth-proxy helpers; these errors surface
// a 503 when the upstream auth call fails or times out.

export class AuthServiceError extends Error {
  constructor(
    message: string,
    public readonly statusCode?: number,
  ) {
    super(message);
    this.name = "AuthServiceError";
  }
}

export class AuthServiceUnavailableError extends Error {
  constructor() {
    super("Auth service unavailable");
    this.name = "AuthServiceUnavailableError";
  }
}
