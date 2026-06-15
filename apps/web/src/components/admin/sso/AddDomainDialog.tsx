"use client";

import { useState } from "react";

import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// ── Types ────────────────────────────────────────────────────────────────────

type ConfigSummary = { id: string; provider: string };

interface AddDomainDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  organizationId: string;
  configs: ConfigSummary[];
  onSuccess: () => void;
  /**
   * API path prefix for SSO routes — defaults to workspace-admin
   * `/api/admin/sso`. Org-admin pages pass `/api/organization/sso`.
   */
  apiBasePath?: string;
}

function providerLabel(provider: string): string {
  const labels: Record<string, string> = {
    GOOGLE_OIDC: "Google",
    MICROSOFT_OIDC: "Microsoft",
    OKTA_OIDC: "Okta",
    GENERIC_SAML: "SAML",
    CLEVER: "Clever",
    CLASSLINK: "ClassLink",
  };
  return labels[provider] ?? provider;
}

export function AddDomainDialog({
  open,
  onOpenChange,
  organizationId,
  configs,
  onSuccess,
  apiBasePath,
}: AddDomainDialogProps) {
  const apiBase = apiBasePath ?? "/api/admin/sso";
  const [domain, setDomain] = useState("");
  const [ssoConfigId, setSsoConfigId] = useState<string>(
    configs.length === 1 ? configs[0].id : "",
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const trimmed = domain.trim();
    if (!trimmed) {
      setError("Domain is required.");
      return;
    }
    if (!ssoConfigId) {
      setError("Please select an SSO provider.");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch(`${apiBase}/domains`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          domain: trimmed,
          organizationId,
          ssoConfigId,
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as { error?: string };
        setError(body.error ?? "Failed to add domain.");
        return;
      }

      setDomain("");
      setSsoConfigId(configs.length === 1 ? configs[0].id : "");
      onSuccess();
    } catch {
      setError("An unexpected error occurred.");
    } finally {
      setSaving(false);
    }
  }

  function handleOpenChange(next: boolean) {
    if (!next) {
      setDomain("");
      setSsoConfigId(configs.length === 1 ? configs[0].id : "");
      setError(null);
    }
    onOpenChange(next);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Domain</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          <div className="space-y-1.5">
            <Label htmlFor="add-domain-input">Domain</Label>
            <Input
              id="add-domain-input"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              placeholder="school.edu"
              disabled={saving}
              autoFocus
            />
          </div>

          {configs.length > 1 && (
            <div className="space-y-1.5">
              <Label htmlFor="add-domain-provider">SSO Provider</Label>
              <Select
                value={ssoConfigId}
                onValueChange={setSsoConfigId}
                disabled={saving}
              >
                <SelectTrigger id="add-domain-provider">
                  <SelectValue placeholder="Select provider" />
                </SelectTrigger>
                <SelectContent>
                  {configs.map((config) => (
                    <SelectItem key={config.id} value={config.id}>
                      {providerLabel(config.provider)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {error && (
            <p className="text-sm text-destructive">{error}</p>
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              sound="swoosh"
              onClick={() => handleOpenChange(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Adding..." : "Add Domain"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
