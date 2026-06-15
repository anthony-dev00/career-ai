"use client";

import { useEffect, useState } from "react";

import type { Session } from "./server";

type SignInOptions = {
  email?: string;
  password?: string;
  callbackUrl?: string;
  redirect?: boolean;
  admin?: boolean;
};

type SignInResponse =
  | { ok: true; error?: undefined }
  | { ok: false; error?: string; code?: string; ssoConfigId?: string; provider?: string };

export async function getSession(): Promise<Session | null> {
  try {
    const res = await fetch("/api/auth/session", { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as Session;
  } catch {
    return null;
  }
}

export function useSession() {
  const [data, setData] = useState<Session | null>(null);
  const [status, setStatus] = useState<"loading" | "authenticated" | "unauthenticated">("loading");

  useEffect(() => {
    let mounted = true;
    getSession().then((session) => {
      if (!mounted) return;
      setData(session);
      setStatus(session ? "authenticated" : "unauthenticated");
    });
    return () => {
      mounted = false;
    };
  }, []);

  return { data, status };
}

export async function signIn(
  _provider?: string,
  options?: SignInOptions,
): Promise<SignInResponse> {
  try {
    const res = await fetch(options?.admin ? "/api/admin/login" : "/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: options?.email,
        password: options?.password,
      }),
    });

    if (options?.redirect && options.callbackUrl && res.ok) {
      window.location.href = options.callbackUrl;
      return { ok: true };
    }

    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      return {
        ok: false,
        error: body?.error ?? "Unable to sign in",
        code: body?.code,
        ssoConfigId: body?.ssoConfigId,
        provider: body?.provider,
      };
    }

    return { ok: true };
  } catch {
    return { ok: false, error: "Unable to sign in" };
  }
}

export async function signOut(options?: { callbackUrl?: string }) {
  try {
    await fetch("/api/auth/logout", {
      method: "POST",
      credentials: "include",
      cache: "no-store",
    });
  } catch {
  }
  if (options?.callbackUrl) {
    window.location.href = options.callbackUrl;
  } else {
    window.location.reload();
  }
}
