import { CREDIT_FEATURE_LABELS } from "@/lib/credits/plans";
import type { CreditFeature } from "@/lib/credits/types";

interface PooledUsageProps {
  totalRuns: number;
  featureCounts: Record<string, number>;
  recentSessions: Array<{
    id: string;
    feature: string;
    title: string;
    status: string;
    date: string;
  }>;
}

const numberFmt = new Intl.NumberFormat("en-US");
const dateTimeFmt = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

function resolveFeatureLabel(feature: string): string {
  const label = CREDIT_FEATURE_LABELS[feature as CreditFeature];
  if (label) return label;
  return feature
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function PooledUsagePage({
  totalRuns,
  featureCounts,
  recentSessions,
}: PooledUsageProps) {
  const featureRows = Object.entries(featureCounts)
    .filter(([, count]) => count > 0)
    .sort(([, a], [, b]) => b - a);

  return (
    <div className="min-h-screen bg-secondary/30">
      <div className="px-4 pb-12 pt-8 md:px-6">
        <div className="mx-auto max-w-3xl space-y-6">
          {/* Page header */}
          <header>
            <h1 className="text-2xl font-semibold text-foreground md:text-3xl">
              My usage
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Sessions you have run this billing period.
            </p>
          </header>

          {/* Hero stat */}
          <div className="rounded-xl border border-border bg-white shadow-sm p-8 text-center">
            <p className="text-6xl font-bold text-foreground tabular-nums">
              {numberFmt.format(totalRuns)}
            </p>
            <p className="mt-2 text-base text-muted-foreground">sessions completed</p>
          </div>

          {/* Feature breakdown */}
          {featureRows.length > 0 && (
            <div className="rounded-xl border border-border bg-white shadow-sm p-5">
              <p className="text-sm font-semibold text-foreground mb-4">Sessions by feature</p>
              <div className="flex flex-wrap gap-3">
                {featureRows.map(([feature, count]) => (
                  <div
                    key={feature}
                    className="rounded-lg border border-border bg-secondary/30 px-4 py-3 text-center"
                  >
                    <p className="text-2xl font-semibold text-foreground tabular-nums">
                      {numberFmt.format(count)}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {resolveFeatureLabel(feature)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent sessions */}
          <div className="rounded-xl border border-border bg-white shadow-sm p-5">
            <p className="text-sm font-semibold text-foreground mb-4">Recent sessions</p>
            {recentSessions.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">
                No sessions recorded in this billing period yet.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {recentSessions.map((session) => (
                  <li
                    key={session.id}
                    className="flex items-start justify-between gap-3 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {session.title}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {resolveFeatureLabel(session.feature)}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span
                        className={
                          session.status === "COMPLETED"
                            ? "inline-block rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary"
                            : "inline-block rounded-full bg-secondary/40 px-2 py-0.5 text-xs font-medium text-muted-foreground"
                        }
                      >
                        {session.status.charAt(0) + session.status.slice(1).toLowerCase()}
                      </span>
                      <p className="mt-0.5 text-xs text-muted-foreground">
                        {dateTimeFmt.format(new Date(session.date))}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
