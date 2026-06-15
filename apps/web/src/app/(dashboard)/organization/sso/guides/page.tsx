import Link from "next/link";

import { PLATFORM_GUIDES } from "@/lib/sso/platform-guides";

/**
 * Index of every SSO setup guide. Auth gating is handled by the route
 * group layout (`../layout.tsx`).
 */
export default function OrgSsoGuidesIndexPage() {
  return (
    <section className="space-y-4">
      <header className="space-y-1">
        <h2 className="text-xl font-semibold">Setup guides</h2>
        <p className="text-sm text-muted-foreground">
          Step-by-step instructions for wiring ThorneAI to popular identity
          providers. Each guide includes the deployment-specific values you
          paste into the IdP console.
        </p>
      </header>

      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {PLATFORM_GUIDES.map((guide) => (
          <li key={guide.slug}>
            <Link
              href={`/organization/sso/guides/${guide.slug}`}
              className="block rounded border bg-background p-4 transition hover:border-primary"
            >
              <p className="text-xs uppercase tracking-wider text-muted-foreground">
                {guide.platform} · {guide.protocol}
              </p>
              <p className="mt-1 text-base font-semibold">{guide.shortName}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {guide.summary}
              </p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
