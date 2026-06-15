"use client";

import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

// ── Types ────────────────────────────────────────────────────────────────────

type DomainLink = {
  id: string;
  domain: string;
  verificationStatus: "PENDING" | "VERIFIED" | "FAILED" | "EXPIRED";
};

type CertificateSummary = {
  id: string;
  expiresAt: Date;
  isPrimary: boolean;
};

type SsoConfigSummary = {
  id: string;
  provider: "GOOGLE_OIDC" | "MICROSOFT_OIDC" | "OKTA_OIDC" | "GENERIC_SAML" | "CLEVER" | "CLASSLINK";
  enabled: boolean;
  breakGlassActiveUntil: Date | null;
  domainLinks: DomainLink[];
  /**
   * True iff any `ScimProvider` row exists for this providerId — the
   * `@better-auth/scim` plugin owns the heartbeat / counts.
   */
  hasScimProvider: boolean;
  // Active (non-rotated) certs, ordered by expiresAt asc — first entry is
  // always the earliest to expire.
  certificates?: CertificateSummary[];
  _count: {
    roleMappings: number;
    certificates: number;
  };
};

// Matches the CERT_EXPIRING_SOON threshold enforced by the nightly
// certificate-expiry-check job — keep them in sync.
const CERT_EXPIRY_WARNING_DAYS = 30;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

interface SsoOverviewProps {
  organizationId: string;
  configs: SsoConfigSummary[];
  /**
   * Optional override for "Manage X" link prefixes. Defaults to the
   * workspace-admin path so existing admin pages keep working. Org-admin
   * pages pass `/organization/sso`.
   */
  linkBasePath?: string;
}

// ── Constants ────────────────────────────────────────────────────────────────

const PROVIDER_LABELS: Record<SsoConfigSummary["provider"], string> = {
  GOOGLE_OIDC: "Google",
  MICROSOFT_OIDC: "Microsoft",
  OKTA_OIDC: "Okta",
  GENERIC_SAML: "SAML",
  CLEVER: "Clever",
  CLASSLINK: "ClassLink",
};

const DOMAIN_STATUS_VARIANT: Record<DomainLink["verificationStatus"], "warning" | "success" | "destructive" | "secondary"> = {
  PENDING: "warning",
  VERIFIED: "success",
  FAILED: "destructive",
  EXPIRED: "secondary",
};

// ── Component ────────────────────────────────────────────────────────────────

export function SsoOverview({ organizationId, configs, linkBasePath }: SsoOverviewProps) {
  const basePath = linkBasePath ?? `/admin/organizations/${organizationId}/sso`;

  // Find active break-glass across all configs
  const activeBreakGlass = configs.find(
    (c) => c.breakGlassActiveUntil && new Date(c.breakGlassActiveUntil) > new Date(),
  );

  // Find the soonest-expiring certificate across all configs so we can
  // surface a banner matching the nightly CERT_EXPIRING_SOON audit event.
  const now = Date.now();
  const expiringCerts = configs
    .flatMap((c) =>
      (c.certificates ?? []).map((cert) => ({
        provider: PROVIDER_LABELS[c.provider],
        expiresAt: new Date(cert.expiresAt),
        isPrimary: cert.isPrimary,
        daysUntilExpiry: Math.ceil(
          (new Date(cert.expiresAt).getTime() - now) / MS_PER_DAY,
        ),
      })),
    )
    .filter((c) => c.daysUntilExpiry <= CERT_EXPIRY_WARNING_DAYS)
    .sort((a, b) => a.expiresAt.getTime() - b.expiresAt.getTime());

  const soonest = expiringCerts[0];
  const expired = soonest && soonest.daysUntilExpiry <= 0;

  // Aggregate counts across all configs
  const totalRoleMappings = configs.reduce((sum, c) => sum + c._count.roleMappings, 0);
  const totalCertificates = configs.reduce((sum, c) => sum + c._count.certificates, 0);
  const allDomains = configs.flatMap((c) => c.domainLinks);
  const hasAnyScim = configs.some((c) => c.hasScimProvider);

  // ── Empty state ──────────────────────────────────────────────────────────

  if (configs.length === 0) {
    return (
      <Card>
        <CardContent className="flex flex-col items-center justify-center py-12 gap-4">
          <p className="text-muted-foreground text-sm">No SSO configured for this organization.</p>
          <Link
            href={`${basePath}/providers`}
            className="text-sm font-medium text-primary underline-offset-4 hover:underline"
          >
            Add a provider to get started
          </Link>
        </CardContent>
      </Card>
    );
  }

  // ── Main dashboard ───────────────────────────────────────────────────────

  return (
    <div className="space-y-6">
      {/* Break-glass warning banner */}
      {activeBreakGlass && (
        <div className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span className="font-semibold">Break-glass access is active.</span>{" "}
          Password fallback is temporarily enabled and expires at{" "}
          <span className="font-medium">
            {new Date(activeBreakGlass.breakGlassActiveUntil!).toLocaleString()}
          </span>
          .
        </div>
      )}

      {/* Certificate-expiring banner — mirrors the nightly CERT_EXPIRING_SOON
          audit event so operators see the same signal in the UI. */}
      {soonest && expired && (
        <div
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <span className="font-semibold">
            {soonest.provider} {soonest.isPrimary ? "primary " : ""}certificate
            has expired.
          </span>{" "}
          Signature validation will fail until a new certificate is uploaded.{" "}
          <Link
            href={`${basePath}/providers`}
            className="font-medium underline-offset-4 hover:underline"
          >
            Rotate certificate
          </Link>
          .
        </div>
      )}
      {soonest && !expired && (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-800"
        >
          <span className="font-semibold">
            {soonest.provider} {soonest.isPrimary ? "primary " : ""}certificate
            expires in {soonest.daysUntilExpiry}{" "}
            {soonest.daysUntilExpiry === 1 ? "day" : "days"}.
          </span>{" "}
          Rotate it before{" "}
          <span className="font-medium">
            {soonest.expiresAt.toLocaleDateString()}
          </span>{" "}
          to avoid an outage.{" "}
          <Link
            href={`${basePath}/providers`}
            className="font-medium underline-offset-4 hover:underline"
          >
            Rotate certificate
          </Link>
          .
        </div>
      )}

      {/* 3-column grid */}
      <div className="grid gap-4 md:grid-cols-3">
        {/* Providers card */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Providers</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {configs.map((config) => (
              <div key={config.id} className="flex items-center justify-between gap-2">
                <span className="text-sm">{PROVIDER_LABELS[config.provider]}</span>
                <Badge variant={config.enabled ? "success" : "secondary"}>
                  {config.enabled ? "Active" : "Disabled"}
                </Badge>
              </div>
            ))}
            <div className="pt-2">
              <Link
                href={`${basePath}/providers`}
                className="text-xs text-primary underline-offset-4 hover:underline"
              >
                Manage providers
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Domains card */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">Domains</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {allDomains.length === 0 ? (
              <p className="text-sm text-muted-foreground">No domains linked.</p>
            ) : (
              allDomains.map((domain) => (
                <div key={domain.id} className="flex items-center justify-between gap-2">
                  <span className="text-sm truncate">{domain.domain}</span>
                  <Badge variant={DOMAIN_STATUS_VARIANT[domain.verificationStatus]}>
                    {domain.verificationStatus.charAt(0) +
                      domain.verificationStatus.slice(1).toLowerCase()}
                  </Badge>
                </div>
              ))
            )}
            <div className="pt-2">
              <Link
                href={`${basePath}/domains`}
                className="text-xs text-primary underline-offset-4 hover:underline"
              >
                Manage domains
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* SCIM Provisioning card */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base font-semibold">SCIM Provisioning</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {!hasAnyScim ? (
              <p className="text-sm text-muted-foreground">No SCIM token issued.</p>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm">Status</span>
                <Badge variant="success">Token issued</Badge>
              </div>
            )}
            <div className="pt-2">
              <Link
                href={`${basePath}/scim`}
                className="text-xs text-primary underline-offset-4 hover:underline"
              >
                Manage SCIM
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Summary row */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Role mappings summary */}
        <Card>
          <CardContent className="flex items-center justify-between py-4">
            <div>
              <p className="text-sm font-medium">Role Mapping Rules</p>
              <p className="text-2xl font-bold">{totalRoleMappings}</p>
            </div>
            <Link
              href={`${basePath}/roles`}
              className="text-sm text-primary underline-offset-4 hover:underline"
            >
              Manage
            </Link>
          </CardContent>
        </Card>

        {/* Certificates summary */}
        <Card>
          <CardContent className="flex items-center justify-between py-4">
            <div>
              <p className="text-sm font-medium">Certificates</p>
              <p className="text-2xl font-bold">{totalCertificates}</p>
            </div>
            <Link
              href={`${basePath}/audit`}
              className="text-sm text-primary underline-offset-4 hover:underline"
            >
              View audit log
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
