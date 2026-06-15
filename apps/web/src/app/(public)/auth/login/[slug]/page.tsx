import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import Image from "next/image";

import { SsoProviderButton } from "@/components/auth/sso-provider-button";

export const dynamic = "force-dynamic";

type OrgResponse =
  | {
      organizationId: string;
      orgName: string;
      ssoRequired: false;
    }
  | {
      organizationId: string;
      orgName: string;
      ssoRequired: true;
      provider: string;
      ssoConfigId: string;
      passwordFallback?: boolean;
      enforceSSO?: boolean;
    }
  | {
      organizationId: string;
      orgName: string;
      ssoRequired: true;
      multipleProviders: true;
      ssoConfigs: Array<{ provider: string; ssoConfigId: string }>;
    }
  | { error: string };

function getBaseUrl(): string {
  // Server-rendered fetch needs an absolute URL. Prefer the internal auth app
  // directly to avoid a self-request + extra hop through the web proxy.
  return (
    process.env.AUTH_APP_URL ??
    process.env.NEXT_PUBLIC_APP_URL ??
    process.env.APP_URL ??
    "http://localhost:4000"
  );
}

async function lookupOrg(slug: string): Promise<OrgResponse | null> {
  const base = getBaseUrl();
  try {
    const res = await fetch(
      `${base}/api/auth/org/${encodeURIComponent(slug)}`,
      { cache: "no-store", headers: { Accept: "application/json" } },
    );
    if (res.status === 404) return null;
    if (!res.ok) return null;
    return (await res.json()) as OrgResponse;
  } catch {
    return null;
  }
}

export default async function OrgSsoLoginPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const data = await lookupOrg(slug);

  if (!data || "error" in data) {
    notFound();
  }

  // Org exists but has no SSO configured — send them to the standard signin
  // flow where they can enter credentials.
  if (!data.ssoRequired) {
    redirect("/auth/signin");
  }

  // Single provider — one-click: go straight to the SSO redirect endpoint.
  // This is the whole point of vanity URLs, so skip the picker screen.
  if ("provider" in data) {
    redirect(
      `/api/auth/sso/redirect?ssoConfigId=${encodeURIComponent(data.ssoConfigId)}`,
    );
  }

  // Multiple providers — show a picker scoped to this org.
  const providers = data.ssoConfigs;

  return (
    <main className="relative -mt-[96px] min-h-screen overflow-hidden bg-blue-950 pb-24 pt-[216px] text-white sm:pt-[240px]">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[760px] sm:h-[700px]"
        style={{
          background:
            "radial-gradient(ellipse 100.8% 41.4% at 50% 0%, rgba(30,64,175,0.5) 0%, rgba(30,64,175,0) 70%)",
        }}
      />

      <div className="relative mx-auto w-full max-w-[520px] px-6">
        <section className="w-full">
          <div className="rounded-[20px] border border-blue-100 bg-amber-50 px-6 py-8 text-slate-900 shadow-[0_12px_40px_rgba(13,27,75,0.07)] sm:px-8 sm:py-10">
            <div className="mx-auto flex w-fit items-center justify-center gap-3 text-center">
              <Image
                src="/images/logo.png"
                alt="MyThorneAI"
                width={40}
                height={40}
                className="rounded-full"
                priority
              />
              <div className="flex flex-col items-center">
                <span className="text-[18px] font-bold leading-tight text-blue-800">
                  MyThorneAI
                </span>
                <span className="text-[11px] text-amber-700">
                  Career Readiness for Students in Transition
                </span>
              </div>
            </div>

            <h1 className="mt-8 text-[24px] font-bold leading-8 tracking-[-0.02em] text-slate-900">
              Sign in to {data.orgName}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Choose a sign-in provider to continue.
            </p>

            <div className="mt-5 flex flex-col gap-3">
              {providers.map((p) => (
                <SsoProviderButton
                  key={p.ssoConfigId}
                  provider={p.provider}
                  ssoConfigId={p.ssoConfigId}
                />
              ))}
            </div>

            <p className="mt-5 text-center text-sm text-slate-600">
              Not part of {data.orgName}?{" "}
              <Link
                href="/auth/signin"
                className="font-semibold text-amber-500 transition hover:text-amber-600"
              >
                Use a different account
              </Link>
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
