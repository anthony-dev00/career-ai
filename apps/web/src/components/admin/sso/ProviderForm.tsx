"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

// ── Types ────────────────────────────────────────────────────────────────────

type SsoProvider = "GOOGLE_OIDC" | "MICROSOFT_OIDC" | "OKTA_OIDC" | "GENERIC_SAML" | "CLEVER" | "CLASSLINK";
type SsoProtocol = "OIDC" | "SAML";
type ProvisioningMode = "AUTO_PROVISION" | "INVITE_REQUIRED";
type DefaultRole = "STUDENT" | "TEACHER" | "ORG_ADMIN";

type ExistingConfig = {
  id: string;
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
};

interface ProviderFormProps {
  organizationId: string;
  config?: ExistingConfig;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: () => void;
  /**
   * API path prefix for SSO routes — defaults to workspace-admin
   * `/api/admin/sso`. Org-admin pages pass `/api/organization/sso`.
   */
  apiBasePath?: string;
}

// ── Constants ────────────────────────────────────────────────────────────────

const PROVIDER_OPTIONS: { value: SsoProvider; label: string; protocol: SsoProtocol }[] = [
  { value: "GOOGLE_OIDC", label: "Google (OIDC)", protocol: "OIDC" },
  { value: "MICROSOFT_OIDC", label: "Microsoft (OIDC)", protocol: "OIDC" },
  { value: "OKTA_OIDC", label: "Okta (OIDC)", protocol: "OIDC" },
  { value: "GENERIC_SAML", label: "SAML 2.0", protocol: "SAML" },
  { value: "CLEVER", label: "Clever", protocol: "OIDC" },
  { value: "CLASSLINK", label: "ClassLink", protocol: "OIDC" },
];

function protocolForProvider(provider: SsoProvider): SsoProtocol {
  return PROVIDER_OPTIONS.find((p) => p.value === provider)?.protocol ?? "OIDC";
}

// ── Component ────────────────────────────────────────────────────────────────

export function ProviderForm({
  organizationId,
  config,
  open,
  onOpenChange,
  onSuccess,
  apiBasePath,
}: ProviderFormProps) {
  const isEdit = Boolean(config);
  const apiBase = apiBasePath ?? "/api/admin/sso";

  // Provider selection (new only)
  const [provider, setProvider] = useState<SsoProvider>(
    (config?.provider as SsoProvider) ?? "GOOGLE_OIDC",
  );

  // Derive protocol from provider
  const protocol: SsoProtocol = isEdit
    ? (config!.protocol as SsoProtocol)
    : protocolForProvider(provider);

  // OIDC fields
  const [clientId, setClientId] = useState(config?.clientId ?? "");
  const [clientSecret, setClientSecret] = useState("");
  const [issuerUrl, setIssuerUrl] = useState(config?.issuerUrl ?? "");

  // SAML fields
  const [idpEntityId, setIdpEntityId] = useState(config?.idpEntityId ?? "");
  const [idpSsoUrl, setIdpSsoUrl] = useState(config?.idpSsoUrl ?? "");
  const [idpMetadataUrl, setIdpMetadataUrl] = useState(config?.idpMetadataUrl ?? "");

  // Common fields
  const [provisioningMode, setProvisioningMode] = useState<ProvisioningMode>(
    (config?.provisioningMode as ProvisioningMode) ?? "INVITE_REQUIRED",
  );
  const [defaultRole, setDefaultRole] = useState<DefaultRole>(
    (config?.defaultRole as DefaultRole) ?? "STUDENT",
  );
  const [passwordFallback, setPasswordFallback] = useState(
    config?.passwordFallback ?? true,
  );
  const [enforceSSO, setEnforceSSO] = useState(config?.enforceSSO ?? false);

  // Form state
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // When provider changes (new mode), reset protocol-specific fields
  function handleProviderChange(value: SsoProvider) {
    setProvider(value);
    setClientId("");
    setClientSecret("");
    setIssuerUrl("");
    setIdpEntityId("");
    setIdpSsoUrl("");
    setIdpMetadataUrl("");
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setSaving(true);

    try {
      const currentProtocol = isEdit
        ? (config!.protocol as SsoProtocol)
        : protocolForProvider(provider);

      const payload: Record<string, unknown> = {
        provisioningMode,
        defaultRole,
        passwordFallback,
        enforceSSO,
      };

      if (!isEdit) {
        payload.organizationId = organizationId;
        payload.provider = provider;
        payload.protocol = currentProtocol;
      }

      if (currentProtocol === "OIDC") {
        if (clientId) payload.clientId = clientId;
        // Only send clientSecret when it's provided (edit: blank = keep existing)
        if (clientSecret) payload.clientSecret = clientSecret;
        if (issuerUrl) payload.issuerUrl = issuerUrl;
      } else {
        if (idpEntityId) payload.idpEntityId = idpEntityId;
        if (idpSsoUrl) payload.idpSsoUrl = idpSsoUrl;
        if (idpMetadataUrl) payload.idpMetadataUrl = idpMetadataUrl;
      }

      const url = isEdit
        ? `${apiBase}/config/${config!.id}`
        : `${apiBase}/config`;
      const method = isEdit ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        const message =
          (body as { error?: string })?.error ?? "Unable to save provider.";
        setError(message);
        return;
      }

      onSuccess();
      onOpenChange(false);
    } catch {
      setError("An unexpected error occurred. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Edit Identity Provider" : "Add Identity Provider"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 py-2">
          {/* Provider selector — new mode only */}
          {!isEdit ? (
            <div className="space-y-1.5">
              <Label htmlFor="provider-select">Provider</Label>
              <Select
                value={provider}
                onValueChange={(v) => handleProviderChange(v as SsoProvider)}
              >
                <SelectTrigger id="provider-select" className="w-full">
                  <SelectValue placeholder="Select provider" />
                </SelectTrigger>
                <SelectContent>
                  {PROVIDER_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          {/* OIDC fields */}
          {protocol === "OIDC" ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="client-id">Client ID</Label>
                <Input
                  id="client-id"
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  placeholder="Enter client ID"
                  autoComplete="off"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="client-secret">Client Secret</Label>
                <Input
                  id="client-secret"
                  type="password"
                  value={clientSecret}
                  onChange={(e) => setClientSecret(e.target.value)}
                  placeholder={
                    isEdit ? "Leave blank to keep existing" : "Enter client secret"
                  }
                  autoComplete="new-password"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="issuer-url">Issuer URL</Label>
                <Input
                  id="issuer-url"
                  value={issuerUrl}
                  onChange={(e) => setIssuerUrl(e.target.value)}
                  placeholder="https://accounts.example.com"
                />
              </div>
            </>
          ) : null}

          {/* SAML fields */}
          {protocol === "SAML" ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="idp-entity-id">IdP Entity ID</Label>
                <Input
                  id="idp-entity-id"
                  value={idpEntityId}
                  onChange={(e) => setIdpEntityId(e.target.value)}
                  placeholder="https://idp.example.com/entity"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="idp-sso-url">IdP SSO URL</Label>
                <Input
                  id="idp-sso-url"
                  value={idpSsoUrl}
                  onChange={(e) => setIdpSsoUrl(e.target.value)}
                  placeholder="https://idp.example.com/sso"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="idp-metadata-url">
                  Metadata URL{" "}
                  <span className="text-muted-foreground font-normal">(optional)</span>
                </Label>
                <Input
                  id="idp-metadata-url"
                  value={idpMetadataUrl}
                  onChange={(e) => setIdpMetadataUrl(e.target.value)}
                  placeholder="https://idp.example.com/metadata"
                />
              </div>
            </>
          ) : null}

          {/* Common fields */}
          <div className="space-y-1.5">
            <Label htmlFor="provisioning-mode">Provisioning mode</Label>
            <Select
              value={provisioningMode}
              onValueChange={(v) => setProvisioningMode(v as ProvisioningMode)}
            >
              <SelectTrigger id="provisioning-mode" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="INVITE_REQUIRED">Invite only</SelectItem>
                <SelectItem value="AUTO_PROVISION">Automatic</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="default-role">Default role</Label>
            <Select
              value={defaultRole}
              onValueChange={(v) => setDefaultRole(v as DefaultRole)}
            >
              <SelectTrigger id="default-role" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="STUDENT">Student</SelectItem>
                <SelectItem value="TEACHER">Teacher</SelectItem>
                <SelectItem value="ORG_ADMIN">Org Admin</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border px-4 py-3">
            <div className="space-y-0.5">
              <Label htmlFor="password-fallback" className="cursor-pointer">
                Password fallback
              </Label>
              <p className="text-xs text-muted-foreground">
                Allow users to log in with a password when SSO is unavailable.
              </p>
            </div>
            <Switch
              id="password-fallback"
              checked={passwordFallback}
              onCheckedChange={setPasswordFallback}
            />
          </div>

          <div className="flex items-center justify-between rounded-lg border border-border px-4 py-3">
            <div className="space-y-0.5">
              <Label htmlFor="enforce-sso" className="cursor-pointer">
                Enforce SSO
              </Label>
              <p className="text-xs text-muted-foreground">
                Require all members to authenticate through this provider.
              </p>
            </div>
            <Switch
              id="enforce-sso"
              checked={enforceSSO}
              onCheckedChange={setEnforceSSO}
            />
          </div>

          {error ? (
            <p className="text-sm text-destructive">{error}</p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : isEdit ? "Save changes" : "Add provider"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
