import Link from "next/link";
import { notFound } from "next/navigation";

import { findGuide, PLATFORM_GUIDES } from "@/lib/sso/platform-guides";
import {
  PlatformGuideRenderer,
  type SpValues,
} from "@/components/org-admin/sso/PlatformGuide";
import { getSessionFromCookies } from "@/lib/auth";

/**
 * Per-platform SSO setup guide. Auth gating is handled by the route group
 * layout (`../../layout.tsx`); we only need the active organizationId here
 * to compute SP-side URLs that operators paste into the IdP.
 */

const AUTH_APP_URL =
  process.env.AUTH_APP_URL ?? "http://localhost:4000";
const WEB_APP_URL =
  process.env.WEB_APP_URL ??
  process.env.NEXT_PUBLIC_APP_URL ??
  process.env.APP_URL ??
  "http://localhost:3000";

function buildSpValues(): SpValues {
  // The SAML SP endpoints live on the auth subdomain — they're scoped per
  // SsoConfig id. Until a config exists we substitute a placeholder string;
  // the operator overwrites this with the real config id once they save
  // the provider, and the IdP-side fields update accordingly.
  const placeholder = `<sso-config-id>`;
  const samlMetadataUrl = `${AUTH_APP_URL}/api/auth/sso/saml2/sp/metadata/${placeholder}`;
  return {
    acsUrl: `${AUTH_APP_URL}/api/auth/sso/saml2/sp/acs/${placeholder}`,
    entityId: samlMetadataUrl,
    spMetadataUrl: samlMetadataUrl,
    redirectUri: `${AUTH_APP_URL}/api/auth/sso/callback/${placeholder}`,
    postLogoutRedirectUri: `${WEB_APP_URL}/auth/signin`,
  };
}

// Pre-render every known guide at build time. Unknown slugs 404.
export function generateStaticParams() {
  return PLATFORM_GUIDES.map((g) => ({ platform: g.slug }));
}

export default async function OrgSsoGuidePage({
  params,
}: {
  params: Promise<{ platform: string }>;
}) {
  const { platform } = await params;
  const guide = findGuide(platform);
  if (!guide) {
    notFound();
  }

  // The org-admin layout already redirects non-ORG_ADMINs; the session
  // lookup here is purely defensive (so render doesn't crash if the cookie
  // is missing for any reason). The SP values are deployment-derived, not
  // org-specific, so we don't actually need the organization id to render.
  await getSessionFromCookies("user");
  const sp = buildSpValues();

  return (
    <div className="space-y-4">
      <Link
        href="/organization/sso/guides"
        className="text-sm text-muted-foreground hover:text-foreground"
      >
        ← All setup guides
      </Link>
      <PlatformGuideRenderer guide={guide} sp={sp} />
    </div>
  );
}
