"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { ProviderForm } from "@/components/admin/sso/ProviderForm";

// ── Types ────────────────────────────────────────────────────────────────────

type Certificate = {
  id: string;
  fingerprint: string;
  isPrimary: boolean;
  expiresAt: Date;
};

type SsoConfig = {
  id: string;
  organizationId: string;
  provider: string;
  protocol: string;
  clientId: string | null;
  issuerUrl: string | null;
  idpEntityId: string | null;
  idpSsoUrl: string | null;
  idpSloUrl: string | null;
  idpMetadataUrl: string | null;
  provisioningMode: string;
  passwordFallback: boolean;
  defaultRole: string;
  enforceSSO: boolean;
  enabled: boolean;
  certificates: Certificate[];
};

interface ProviderListProps {
  organizationId: string;
  configs: SsoConfig[];
  /**
   * API path prefix for SSO routes — defaults to workspace-admin
   * `/api/admin/sso`. Org-admin pages pass `/api/organization/sso`.
   */
  apiBasePath?: string;
}

// ── Constants ────────────────────────────────────────────────────────────────

const PROVIDER_LABELS: Record<string, string> = {
  GOOGLE_OIDC: "Google (OIDC)",
  MICROSOFT_OIDC: "Microsoft (OIDC)",
  OKTA_OIDC: "Okta (OIDC)",
  GENERIC_SAML: "SAML 2.0",
  CLEVER: "Clever",
  CLASSLINK: "ClassLink",
};

const PROVISIONING_LABELS: Record<string, string> = {
  AUTO_PROVISION: "Auto-provision",
  INVITE_REQUIRED: "Invite required",
};

const ROLE_LABELS: Record<string, string> = {
  STUDENT: "Student",
  INSTRUCTOR: "Instructor",
  CUSTOM: "Custom",
};

// ── Component ────────────────────────────────────────────────────────────────

export function ProviderList({
  organizationId,
  configs,
  apiBasePath,
}: ProviderListProps) {
  const router = useRouter();
  const [addOpen, setAddOpen] = useState(false);
  const [editConfig, setEditConfig] = useState<SsoConfig | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const apiBase = apiBasePath ?? "/api/admin/sso";

  async function handleToggle(configId: string, enabled: boolean) {
    setTogglingId(configId);
    try {
      await fetch(`${apiBase}/config/${configId}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
      });
      router.refresh();
    } finally {
      setTogglingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold">Identity Providers</h2>
        <Button size="sm" sound="swoosh" onClick={() => setAddOpen(true)}>
          Add Provider
        </Button>
      </div>

      {/* Empty state */}
      {configs.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            <p className="text-sm text-muted-foreground">
              No identity providers configured yet.
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-4"
              onClick={() => setAddOpen(true)}
            >
              Add your first provider
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {configs.map((config) => (
            <Card key={config.id}>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <CardTitle className="text-base truncate">
                      {PROVIDER_LABELS[config.provider] ?? config.provider}
                    </CardTitle>
                    <Badge variant={config.enabled ? "success" : "secondary"}>
                      {config.enabled ? "Active" : "Disabled"}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <Switch
                      checked={config.enabled}
                      disabled={togglingId === config.id}
                      onCheckedChange={(checked) =>
                        void handleToggle(config.id, checked)
                      }
                      aria-label={`Toggle ${PROVIDER_LABELS[config.provider] ?? config.provider}`}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setEditConfig(config)}
                    >
                      Edit
                    </Button>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-muted-foreground">Protocol</dt>
                    <dd className="font-medium">{config.protocol}</dd>
                  </div>

                  {config.protocol === "OIDC" && config.issuerUrl ? (
                    <div className="col-span-2 sm:col-span-2">
                      <dt className="text-muted-foreground">Issuer URL</dt>
                      <dd className="font-medium truncate">{config.issuerUrl}</dd>
                    </div>
                  ) : null}

                  {config.protocol === "SAML" && config.idpEntityId ? (
                    <div className="col-span-2 sm:col-span-2">
                      <dt className="text-muted-foreground">Entity ID</dt>
                      <dd className="font-medium truncate">{config.idpEntityId}</dd>
                    </div>
                  ) : null}

                  <div>
                    <dt className="text-muted-foreground">Provisioning</dt>
                    <dd className="font-medium">
                      {PROVISIONING_LABELS[config.provisioningMode] ??
                        config.provisioningMode}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-muted-foreground">Default role</dt>
                    <dd className="font-medium">
                      {ROLE_LABELS[config.defaultRole] ?? config.defaultRole}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-muted-foreground">Password fallback</dt>
                    <dd className="font-medium">
                      {config.passwordFallback ? "Allowed" : "Disabled"}
                    </dd>
                  </div>

                  <div>
                    <dt className="text-muted-foreground">Enforce SSO</dt>
                    <dd className="font-medium">
                      {config.enforceSSO ? "Yes" : "No"}
                    </dd>
                  </div>
                </dl>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Add dialog */}
      <ProviderForm
        organizationId={organizationId}
        open={addOpen}
        onOpenChange={setAddOpen}
        onSuccess={() => router.refresh()}
        apiBasePath={apiBase}
      />

      {/* Edit dialog */}
      {editConfig ? (
        <ProviderForm
          organizationId={organizationId}
          config={editConfig}
          open={true}
          onOpenChange={(open) => {
            if (!open) setEditConfig(null);
          }}
          onSuccess={() => {
            setEditConfig(null);
            router.refresh();
          }}
          apiBasePath={apiBase}
        />
      ) : null}
    </div>
  );
}
