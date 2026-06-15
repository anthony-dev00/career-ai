import type { APIRequestContext } from "@playwright/test";

// Re-export the shared loginAsAdmin from curriculum helpers to avoid drift.
export { loginAsAdmin } from "../../curriculum/helpers/auth";

function getCredential(key: string, fallback: string) {
  return process.env[key] ?? fallback;
}

export async function loginAsAdminAPI(request: APIRequestContext) {
  const res = await request.post("/api/admin/login", {
    data: {
      email: getCredential("CURRICULUM_ADMIN_EMAIL", "local.admin@thorneai.dev"),
      password: getCredential("CURRICULUM_ADMIN_PASSWORD", "LocalAdmin123!"),
    },
  });

  if (!res.ok()) {
    throw new Error(`Admin API login failed: ${res.status()} ${res.statusText()}`);
  }

  return res;
}

export async function createAdminInvite(
  request: APIRequestContext,
  overrides?: { email?: string; name?: string; role?: string },
) {
  const suffix = Date.now();
  const res = await request.post("/api/admin/admins/invite", {
    data: {
      email: overrides?.email ?? `tho257-invite-${suffix}@thorneai.dev`,
      name: overrides?.name ?? `THO-257 Test Admin ${suffix}`,
      role: overrides?.role ?? "SUPPORT",
    },
  });

  if (!res.ok()) {
    throw new Error(`Admin invite failed: ${res.status()} ${(await res.text())}`);
  }

  return res.json() as Promise<{
    data: { id: string; email: string; name: string; role: string; expiresAt: string };
  }>;
}
