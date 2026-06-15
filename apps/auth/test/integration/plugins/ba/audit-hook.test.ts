import { describe, it, expect, beforeAll } from "vitest";
import { getTestPrisma } from "@thorneai/test-utils";
import { makeEphemeralAuth } from "../../../helpers/make-ephemeral-auth";
import { auditHook } from "../../../../src/plugins/ba/audit-hook/index";

const prisma = getTestPrisma();

/**
 * Integration tests for the audit-hook plugin.
 *
 * Each scenario asserts that the correct `SsoAuditEvent` row is written (or
 * intentionally NOT written for signup failures) against a real better-auth
 * instance. The `method: "password"` metadata tag distinguishes these from
 * SSO-originated events when the tables are queried later.
 */

/** Call the better-auth handler's sign-in endpoint. */
async function signIn(
  auth: ReturnType<typeof makeEphemeralAuth>,
  email: string,
  password: string,
  extraHeaders: Record<string, string> = {},
): Promise<Response> {
  return auth.handler(
    new Request("http://localhost:4000/api/auth/sign-in/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...extraHeaders,
      },
      body: JSON.stringify({ email, password }),
    }),
  );
}

async function signUp(
  auth: ReturnType<typeof makeEphemeralAuth>,
  email: string,
  password: string,
  name = "Audit Hook Test",
  extraHeaders: Record<string, string> = {},
): Promise<Response> {
  return auth.handler(
    new Request("http://localhost:4000/api/auth/sign-up/email", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...extraHeaders,
      },
      body: JSON.stringify({ email, password, name }),
    }),
  );
}

async function signOut(
  auth: ReturnType<typeof makeEphemeralAuth>,
  cookieHeader: string,
): Promise<Response> {
  return auth.handler(
    new Request("http://localhost:4000/api/auth/sign-out", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        cookie: cookieHeader,
      },
    }),
  );
}

function extractCookieHeader(res: Response): string {
  const setCookies = (
    res.headers as Headers & { getSetCookie(): string[] }
  ).getSetCookie();
  // Fold the `name=value` portion of each Set-Cookie into a single request
  // Cookie header. We discard the attribute segments (Path, HttpOnly, etc.)
  // since the next request just needs the raw key/value pairs.
  return setCookies
    .map((sc) => sc.split(";")[0]!.trim())
    .filter(Boolean)
    .join("; ");
}

describe("ba/audit-hook plugin (integration)", () => {
  let auth: ReturnType<typeof makeEphemeralAuth>;

  beforeAll(() => {
    auth = makeEphemeralAuth([auditHook()]);
  });

  it("scenario 1: successful sign-up writes AUTH_SIGNUP_SUCCESS row", async () => {
    const email = `signup-success-${Date.now()}@example.com`;
    const res = await signUp(auth, email, "Password123");
    expect([200, 201]).toContain(res.status);

    // Path B test isolation: scope to this test's email — without it the
    // assertion sees audits accumulated from other tests in the run.
    const audits = await prisma.organizationAuditLog.findMany({
      where: { metadata: { path: ["email"], equals: email } },
    });
    expect(audits).toHaveLength(1);
    expect(audits[0]!.event).toBe("AUTH_SIGNUP_SUCCESS");
    expect(audits[0]!.actorType).toBe("USER");
    expect(audits[0]!.metadata).toMatchObject({
      method: "password",
      email,
    });
  });

  it("scenario 2: successful sign-in writes AUTH_LOGIN_SUCCESS row", async () => {
    const email = `signin-success-${Date.now()}@example.com`;
    await signUp(auth, email, "Password123");

    // The signup above also writes an AUTH_SIGNUP_SUCCESS row; narrow the
    // query to the login event to keep the assertion specific.
    const res = await signIn(auth, email, "Password123");
    expect(res.status).toBe(200);

    const logins = await prisma.organizationAuditLog.findMany({
      where: {
        event: "AUTH_LOGIN_SUCCESS",
        metadata: { path: ["email"], equals: email },
      },
    });
    expect(logins).toHaveLength(1);
    expect(logins[0]!.actorType).toBe("USER");
    expect(logins[0]!.metadata).toMatchObject({
      method: "password",
      email,
    });
  });

  it("scenario 3: failed sign-in (wrong password) writes AUTH_LOGIN_FAILED row with userId set", async () => {
    const email = `signin-fail-${Date.now()}@example.com`;
    const signUpRes = await signUp(auth, email, "Password123");
    expect([200, 201]).toContain(signUpRes.status);

    // Look up the user we just created so we can assert the audit row
    // pivots back onto their id even though no session was minted.
    const user = await prisma.user.findFirst({
      where: { email: email.toLowerCase() },
      select: { id: true },
    });
    expect(user).not.toBeNull();

    const res = await signIn(auth, email, "WrongPassword9");
    // better-auth returns 401 for bad credentials.
    expect(res.status).toBe(401);

    const failures = await prisma.organizationAuditLog.findMany({
      where: {
        event: "AUTH_LOGIN_FAILED",
        metadata: { path: ["email"], equals: email },
      },
    });
    expect(failures).toHaveLength(1);
    // userId must be set to the matching user so brute-force dashboards can
    // pivot per-account rather than seeing an opaque stream of nulls.
    expect(failures[0]!.userId).toBe(user!.id);
    expect(failures[0]!.metadata).toMatchObject({
      method: "password",
      email,
    });
  });

  it("scenario 4: failed sign-in (unknown email) writes AUTH_LOGIN_FAILED row with userId null", async () => {
    const email = `never-existed-${Date.now()}@example.com`;

    const res = await signIn(auth, email, "Password123");
    expect([400, 401]).toContain(res.status);

    const failures = await prisma.organizationAuditLog.findMany({
      where: {
        event: "AUTH_LOGIN_FAILED",
        metadata: { path: ["email"], equals: email },
      },
    });
    expect(failures).toHaveLength(1);
    // No matching user → userId stays null. We deliberately don't backfill
    // anything here because doing so would leak existence into the log.
    expect(failures[0]!.userId).toBeNull();
    expect(failures[0]!.metadata).toMatchObject({
      method: "password",
      email,
    });
  });

  it("scenario 5: sign-out writes AUTH_LOGOUT_SUCCESS row", async () => {
    const email = `signout-${Date.now()}@example.com`;
    const signUpRes = await signUp(auth, email, "Password123");
    expect([200, 201]).toContain(signUpRes.status);
    const cookie = extractCookieHeader(signUpRes);
    expect(cookie).toBeTruthy();

    // Path B test isolation: sign-out audit currently has NEITHER actorId
    // NOR userId NOR email-in-metadata, so we can't identify "this test's"
    // logout row. Use a count-delta assertion instead: snapshot before
    // sign-out, then verify exactly one new row appeared.
    // FOLLOW-UP: audit-hook should capture actorId on sign-out (the user
    // who's signing themselves out IS the actor) so future tests don't
    // need this dance.
    const beforeCount = await prisma.organizationAuditLog.count({
      where: { event: "AUTH_LOGOUT_SUCCESS" },
    });

    const res = await signOut(auth, cookie);
    expect(res.status).toBe(200);

    const afterCount = await prisma.organizationAuditLog.count({
      where: { event: "AUTH_LOGOUT_SUCCESS" },
    });
    expect(afterCount - beforeCount).toBe(1);

    // Verify the most-recent logout row has the expected metadata shape.
    // (Brittle to concurrent test workers, but singleFork:true rules
    // those out.)
    const latest = await prisma.organizationAuditLog.findFirst({
      where: { event: "AUTH_LOGOUT_SUCCESS" },
      orderBy: { createdAt: "desc" },
    });
    expect(latest!.metadata).toMatchObject({ method: "password" });
  });

  it("scenario 6: IP + user-agent headers flow through the hook onto the row", async () => {
    const email = `headers-${Date.now()}@example.com`;
    await signUp(auth, email, "Password123");

    const res = await signIn(auth, email, "Password123", {
      "x-forwarded-for": "198.51.100.7, 10.0.0.1",
      "user-agent": "audit-hook-harness/0.1",
    });
    expect(res.status).toBe(200);

    const logins = await prisma.organizationAuditLog.findMany({
      where: {
        event: "AUTH_LOGIN_SUCCESS",
        metadata: { path: ["email"], equals: email },
      },
    });
    expect(logins).toHaveLength(1);
    // First XFF token is the client; subsequent tokens are proxy hops.
    expect(logins[0]!.ipAddress).toBe("198.51.100.7");
    expect(logins[0]!.userAgent).toBe("audit-hook-harness/0.1");
  });

  it("scenario 7: two consecutive sign-ins write two rows (no dedupe)", async () => {
    const email = `no-dedupe-${Date.now()}@example.com`;
    await signUp(auth, email, "Password123");

    const first = await signIn(auth, email, "Password123");
    expect(first.status).toBe(200);

    const second = await signIn(auth, email, "Password123");
    expect(second.status).toBe(200);

    const logins = await prisma.organizationAuditLog.findMany({
      where: {
        event: "AUTH_LOGIN_SUCCESS",
        metadata: { path: ["email"], equals: email },
      },
    });
    expect(logins).toHaveLength(2);
  });
});
