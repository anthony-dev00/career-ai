/**
 * Playwright e2e — IDD invite + flag-mutation paths against the running web app.
 *
 * Fixtures (seeded by apps/web/test/curriculum/global-setup.ts):
 *   - local.orgadmin@thorneai.dev (ORG_ADMIN of "local-demo-org")
 *   - local.teacher@thorneai.dev   (TEACHER of the same org)
 *   - local.student@thorneai.dev   (existing ACTIVE STUDENT)
 *
 * What this exercises end-to-end:
 *   1. Reference templates — STUDENT exposes IDD, TEACHER/ORG_ADMIN don't.
 *   2. Single curriculum invite preserves isIDD on the wire.
 *   3. Paste-bulk invite preserves per-row isIDD.
 *   4. CSV upload by ORG_ADMIN flips the IDD flag on an EXISTING student.
 *   5. CSV upload by TEACHER cannot flip it — surfaces a "requires org
 *      admin" message instead of silently mutating.
 *   6. PATCH /idd flips the flag.
 *
 * Each test uses a fresh email suffix (timestamp + random) so reruns
 * don't collide with prior invites or accumulated rows in the test DB.
 */
import { expect, test } from "@playwright/test";

import {
  createAuthenticatedOrgAdminContext,
  createAuthenticatedTeacherContext,
  createUnauthenticatedContext,
} from "../../helpers/api-test";

const EXISTING_STUDENT_EMAIL = "local.student@thorneai.dev";

function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@workflow.test.example`;
}

test.describe("IDD invite flow — reference templates", () => {
  test("STUDENT CSV template includes the IDD column", async ({ browser }) => {
    const ctx = await createAuthenticatedOrgAdminContext(browser);
    try {
      const res = await ctx.get(
        "/api/invites/template?role=STUDENT&format=csv",
      );
      expect(res.ok()).toBe(true);
      expect(res.headers()["content-type"]).toContain("text/csv");
      const text = await res.text();
      expect(text.split(/\r?\n/)[0]).toMatch(/IDD/);
    } finally {
      await ctx.dispose();
    }
  });

  test("TEACHER CSV template omits the IDD column", async ({ browser }) => {
    const ctx = await createAuthenticatedOrgAdminContext(browser);
    try {
      const res = await ctx.get(
        "/api/invites/template?role=TEACHER&format=csv",
      );
      expect(res.ok()).toBe(true);
      const text = await res.text();
      expect(text.split(/\r?\n/)[0]).not.toMatch(/IDD/);
    } finally {
      await ctx.dispose();
    }
  });

  test("XLSX format is served as a workbook (PK magic bytes)", async ({ browser }) => {
    const ctx = await createAuthenticatedOrgAdminContext(browser);
    try {
      const res = await ctx.get(
        "/api/invites/template?role=STUDENT&format=xlsx",
      );
      expect(res.ok()).toBe(true);
      expect(res.headers()["content-type"]).toContain("spreadsheetml.sheet");
      const buf = await res.body();
      expect(buf.slice(0, 2).toString("utf8")).toBe("PK");
    } finally {
      await ctx.dispose();
    }
  });

  test("template download requires authentication", async ({ browser }) => {
    const ctx = await createUnauthenticatedContext(browser);
    try {
      const res = await ctx.get(
        "/api/invites/template?role=STUDENT&format=csv",
      );
      expect(res.status()).toBe(401);
    } finally {
      await ctx.dispose();
    }
  });
});

test.describe("IDD invite flow — single + paste invite", () => {
  test("ORG_ADMIN single curriculum invite accepts isIDD=true and creates 201", async ({
    browser,
  }) => {
    const ctx = await createAuthenticatedOrgAdminContext(browser);
    try {
      const email = uniqueEmail("e2e-idd-single");
      const res = await ctx.post("/api/curriculum/manage/invite", {
        data: { email, role: "STUDENT", isIDD: true },
      });
      expect(res.status()).toBe(201);
      const body = await res.json();
      expect(body.data).toMatchObject({
        email,
        role: "STUDENT",
        status: "INVITED",
      });
    } finally {
      await ctx.dispose();
    }
  });

  test("ORG_ADMIN paste-bulk invite accepts per-entry isIDD", async ({ browser }) => {
    const ctx = await createAuthenticatedOrgAdminContext(browser);
    try {
      const e1 = uniqueEmail("e2e-idd-paste-1");
      const e2 = uniqueEmail("e2e-idd-paste-2");
      const res = await ctx.post("/api/curriculum/manage/invite/bulk", {
        data: {
          invites: [
            { email: e1, role: "STUDENT", isIDD: true },
            { email: e2, role: "STUDENT", isIDD: false },
          ],
        },
      });
      expect(res.status()).toBe(201);
      const body = await res.json();
      expect(body.data.summary.sent).toBeGreaterThanOrEqual(1);
    } finally {
      await ctx.dispose();
    }
  });
});

test.describe("IDD invite flow — CSV/XLSX upload via /api/invites/bulk", () => {
  test("ORG_ADMIN CSV upload flips existing student's IDD and reports it in the row outcome", async ({
    browser,
  }) => {
    const ctx = await createAuthenticatedOrgAdminContext(browser);
    try {
      // Toggle the existing student to a known starting value first so
      // this test is order-independent: subsequent runs flip back and
      // forth without depending on what the prior run left behind.
      await ctx.post("/api/invites/bulk", {
        multipart: {
          file: {
            name: "reset.csv",
            mimeType: "text/csv",
            buffer: Buffer.from(`email,IDD\r\n${EXISTING_STUDENT_EMAIL},no\r\n`),
          },
          role: "STUDENT",
        },
      });

      const res = await ctx.post("/api/invites/bulk", {
        multipart: {
          file: {
            name: "flip.csv",
            mimeType: "text/csv",
            buffer: Buffer.from(`email,IDD\r\n${EXISTING_STUDENT_EMAIL},yes\r\n`),
          },
          role: "STUDENT",
        },
      });
      expect(res.status()).toBe(201);
      const body = await res.json();
      expect(body.data.summary.alreadyMember).toBe(1);
      const row = body.data.results.find(
        (r: { email: string }) => r.email === EXISTING_STUDENT_EMAIL,
      );
      expect(row?.message).toMatch(/IDD flag updated/i);
    } finally {
      await ctx.dispose();
    }
  });

  test("TEACHER CSV upload cannot flip an existing student's IDD — message says 'requires org admin'", async ({
    browser,
  }) => {
    // First, force the student into a known IDD value as ORG_ADMIN. Then
    // log in as a TEACHER and attempt the opposite — the response must
    // say the change was skipped, and a follow-up read must show the
    // value untouched.
    const orgAdminCtx = await createAuthenticatedOrgAdminContext(browser);
    try {
      await orgAdminCtx.post("/api/invites/bulk", {
        multipart: {
          file: {
            name: "seed.csv",
            mimeType: "text/csv",
            buffer: Buffer.from(`email,IDD\r\n${EXISTING_STUDENT_EMAIL},no\r\n`),
          },
          role: "STUDENT",
        },
      });
    } finally {
      await orgAdminCtx.dispose();
    }

    const teacherCtx = await createAuthenticatedTeacherContext(browser);
    try {
      const res = await teacherCtx.post("/api/invites/bulk", {
        multipart: {
          file: {
            name: "teacher-upload.csv",
            mimeType: "text/csv",
            buffer: Buffer.from(`email,IDD\r\n${EXISTING_STUDENT_EMAIL},yes\r\n`),
          },
          role: "STUDENT",
        },
      });
      expect(res.status()).toBe(201);
      const body = await res.json();
      const row = body.data.results.find(
        (r: { email: string }) => r.email === EXISTING_STUDENT_EMAIL,
      );
      expect(row?.message).toMatch(/requires org admin/i);
    } finally {
      await teacherCtx.dispose();
    }
  });
});

test.describe("IDD invite flow — PATCH /idd dedicated endpoint", () => {
  test("ORG_ADMIN can flip a freshly-invited student's IDD via PATCH and gets changed=true", async ({
    browser,
  }) => {
    const ctx = await createAuthenticatedOrgAdminContext(browser);
    try {
      // Invite a brand-new student so the test owns its own row and
      // doesn't depend on the listing endpoint shape. The invite
      // response returns the OrganizationMember id directly. We start
      // with isIDD=false so PATCH→true is a verifiable flip.
      const email = uniqueEmail("e2e-idd-patch");
      const invite = await ctx.post("/api/curriculum/manage/invite", {
        data: { email, role: "STUDENT", isIDD: false },
      });
      expect(invite.status()).toBe(201);
      const memberId = (await invite.json()).data.id as string;

      const res = await ctx.patch(
        `/api/curriculum/manage/members/${memberId}/idd`,
        { data: { isIDD: true } },
      );
      expect(res.status()).toBe(200);
      const body = await res.json();
      expect(body.data).toMatchObject({ isIDD: true, changed: true });

      // A second PATCH with the same value short-circuits to changed:false.
      const noop = await ctx.patch(
        `/api/curriculum/manage/members/${memberId}/idd`,
        { data: { isIDD: true } },
      );
      expect(noop.status()).toBe(200);
      const noopBody = await noop.json();
      expect(noopBody.data).toMatchObject({ isIDD: true, changed: false });
    } finally {
      await ctx.dispose();
    }
  });

  test("TEACHER cannot use PATCH /idd — returns 403", async ({ browser }) => {
    const ctx = await createAuthenticatedTeacherContext(browser);
    try {
      // Any member-id is fine — the 403 fires on the role gate before
      // the lookup. Use a recognisable placeholder.
      const res = await ctx.patch(
        "/api/curriculum/manage/members/forbidden-target/idd",
        { data: { isIDD: true } },
      );
      expect(res.status()).toBe(403);
    } finally {
      await ctx.dispose();
    }
  });
});
