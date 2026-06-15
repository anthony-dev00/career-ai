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

// ── Types ────────────────────────────────────────────────────────────────────

type MappingOperator = "EQUALS" | "CONTAINS" | "STARTS_WITH" | "REGEX";
type OrgRole = "STUDENT" | "TEACHER" | "ORG_ADMIN";

type ConfigSummary = { id: string; provider: string };

type ExistingRoleMapping = {
  id: string;
  ssoConfigId: string;
  attribute: string;
  operator: MappingOperator;
  value: string;
  role: OrgRole;
  priority: number;
};

interface RoleMappingFormProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  configs: ConfigSummary[];
  mapping?: ExistingRoleMapping;
  onSuccess: () => void;
  /**
   * API path prefix for SSO routes — defaults to workspace-admin
   * `/api/admin/sso`. Org-admin pages pass `/api/organization/sso`.
   */
  apiBasePath?: string;
}

// ── Constants ────────────────────────────────────────────────────────────────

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

const OPERATOR_OPTIONS: { value: MappingOperator; label: string }[] = [
  { value: "EQUALS", label: "Equals" },
  { value: "CONTAINS", label: "Contains" },
  { value: "STARTS_WITH", label: "Starts with" },
  { value: "REGEX", label: "Regex" },
];

const ROLE_OPTIONS: { value: OrgRole; label: string }[] = [
  { value: "STUDENT", label: "Student" },
  { value: "TEACHER", label: "Teacher" },
  { value: "ORG_ADMIN", label: "Org Admin" },
];

// ── Component ────────────────────────────────────────────────────────────────

export function RoleMappingForm({
  open,
  onOpenChange,
  configs,
  mapping,
  onSuccess,
  apiBasePath,
}: RoleMappingFormProps) {
  const isEdit = Boolean(mapping);
  const apiBase = apiBasePath ?? "/api/admin/sso";

  const [ssoConfigId, setSsoConfigId] = useState<string>(
    mapping?.ssoConfigId ?? (configs.length === 1 ? configs[0].id : ""),
  );
  const [attribute, setAttribute] = useState(mapping?.attribute ?? "");
  const [operator, setOperator] = useState<MappingOperator>(
    mapping?.operator ?? "EQUALS",
  );
  const [value, setValue] = useState(mapping?.value ?? "");
  const [role, setRole] = useState<OrgRole>(mapping?.role ?? "STUDENT");
  const [priority, setPriority] = useState<number>(mapping?.priority ?? 0);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function handleOpenChange(next: boolean) {
    if (!next) {
      // Reset only for new rule; for edit, keep values so re-open doesn't clear
      if (!isEdit) {
        setSsoConfigId(configs.length === 1 ? configs[0].id : "");
        setAttribute("");
        setOperator("EQUALS");
        setValue("");
        setRole("STUDENT");
        setPriority(0);
      }
      setError(null);
    }
    onOpenChange(next);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!attribute.trim()) {
      setError("Attribute is required.");
      return;
    }
    if (!value.trim()) {
      setError("Value is required.");
      return;
    }
    if (!isEdit && !ssoConfigId) {
      setError("Please select an SSO provider.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        attribute: attribute.trim(),
        operator,
        value: value.trim(),
        role,
        priority,
      };

      const url = isEdit
        ? `${apiBase}/role-mappings/${mapping!.id}`
        : `${apiBase}/config/${ssoConfigId}/role-mappings`;
      const method = isEdit ? "PUT" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as { error?: string };
        setError(body.error ?? "Unable to save rule.");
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
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEdit ? "Edit Role Mapping" : "Add Role Mapping"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 py-2">
          {/* Provider select — new rules only, when multiple configs exist */}
          {!isEdit && configs.length > 1 ? (
            <div className="space-y-1.5">
              <Label htmlFor="rm-provider">Provider</Label>
              <Select
                value={ssoConfigId}
                onValueChange={setSsoConfigId}
                disabled={saving}
              >
                <SelectTrigger id="rm-provider" className="w-full">
                  <SelectValue placeholder="Select provider" />
                </SelectTrigger>
                <SelectContent>
                  {configs.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {providerLabel(c.provider)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          {/* Attribute */}
          <div className="space-y-1.5">
            <Label htmlFor="rm-attribute">Attribute</Label>
            <Input
              id="rm-attribute"
              value={attribute}
              onChange={(e) => setAttribute(e.target.value)}
              placeholder="e.g. department, groups, role"
              disabled={saving}
              autoFocus={!isEdit}
            />
          </div>

          {/* Operator */}
          <div className="space-y-1.5">
            <Label htmlFor="rm-operator">Operator</Label>
            <Select
              value={operator}
              onValueChange={(v) => setOperator(v as MappingOperator)}
              disabled={saving}
            >
              <SelectTrigger id="rm-operator" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {OPERATOR_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Value */}
          <div className="space-y-1.5">
            <Label htmlFor="rm-value">Value</Label>
            <Input
              id="rm-value"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="e.g. Computer Science, admin"
              disabled={saving}
            />
          </div>

          {/* Role */}
          <div className="space-y-1.5">
            <Label htmlFor="rm-role">Role</Label>
            <Select
              value={role}
              onValueChange={(v) => setRole(v as OrgRole)}
              disabled={saving}
            >
              <SelectTrigger id="rm-role" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ROLE_OPTIONS.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Priority */}
          <div className="space-y-1.5">
            <Label htmlFor="rm-priority">Priority</Label>
            <Input
              id="rm-priority"
              type="number"
              value={priority}
              onChange={(e) => setPriority(Number(e.target.value))}
              disabled={saving}
            />
            <p className="text-xs text-muted-foreground">
              Higher priority rules are evaluated first.
            </p>
          </div>

          {error ? (
            <p className="text-sm text-destructive">{error}</p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Saving..." : isEdit ? "Save changes" : "Add rule"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
