import type { PlatformGuide } from "@/lib/sso/platform-guides";

/**
 * Per-deployment SP-side values that are interpolated into each guide's
 * spValues templates. The page determines these from the request origin
 * (or NEXT_PUBLIC_APP_URL in dev) so operators see the URLs they actually
 * paste into the IdP.
 */
export interface SpValues {
  acsUrl: string;
  entityId: string;
  spMetadataUrl: string;
  redirectUri: string;
  postLogoutRedirectUri: string;
}

function interpolate(template: string, sp: SpValues): string {
  return template
    .replace("{ACS_URL}", sp.acsUrl)
    .replace("{ENTITY_ID}", sp.entityId)
    .replace("{SP_METADATA_URL}", sp.spMetadataUrl)
    .replace("{REDIRECT_URI}", sp.redirectUri)
    .replace("{POST_LOGOUT_REDIRECT_URI}", sp.postLogoutRedirectUri);
}

export function PlatformGuideRenderer({
  guide,
  sp,
}: {
  guide: PlatformGuide;
  sp: SpValues;
}) {
  return (
    <article className="space-y-6">
      <header className="space-y-1">
        <p className="text-xs uppercase tracking-wider text-muted-foreground">
          {guide.protocol} setup guide
        </p>
        <h2 className="text-2xl font-semibold">{guide.shortName}</h2>
        <p className="text-sm text-muted-foreground">{guide.summary}</p>
      </header>

      <section className="space-y-3">
        <h3 className="text-base font-semibold">Values to copy into {guide.platform}</h3>
        <p className="text-sm text-muted-foreground">
          These are deployment-specific. Copy them from here into the matching
          field in {guide.platform}.
        </p>
        <ul className="divide-y rounded border bg-background">
          {guide.spValues.map((value) => (
            <li key={value.label} className="p-3">
              <div className="flex items-baseline justify-between gap-3">
                <span className="text-sm font-medium">{value.label}</span>
                <code className="break-all rounded bg-muted px-1.5 py-0.5 text-xs">
                  {interpolate(value.template, sp)}
                </code>
              </div>
              {value.description ? (
                <p className="mt-1 text-xs text-muted-foreground">
                  {value.description}
                </p>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h3 className="text-base font-semibold">Step-by-step</h3>
        <ol className="space-y-3">
          {guide.steps.map((step, idx) => (
            <li
              key={`${guide.slug}-step-${idx}`}
              className="flex gap-3 rounded border bg-background p-3"
            >
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-semibold text-primary">
                {idx + 1}
              </span>
              <div className="space-y-1">
                <p className="text-sm font-medium">{step.title}</p>
                <p className="text-sm text-muted-foreground">{step.body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {guide.pitfalls.length > 0 ? (
        <section className="space-y-2">
          <h3 className="text-base font-semibold">Common pitfalls</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {guide.pitfalls.map((pitfall, idx) => (
              <li key={`${guide.slug}-pitfall-${idx}`}>{pitfall}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {guide.testModeNote ? (
        <section className="rounded border-l-4 border-primary bg-primary/5 p-3 text-sm">
          <p className="font-medium">Test mode</p>
          <p className="text-muted-foreground">{guide.testModeNote}</p>
        </section>
      ) : null}
    </article>
  );
}
