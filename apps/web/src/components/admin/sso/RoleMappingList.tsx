"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { RoleMappingForm } from "@/components/admin/sso/RoleMappingForm";

// ── Types ────────────────────────────────────────────────────────────────────

type MappingOperator = "EQUALS" | "CONTAINS" | "STARTS_WITH" | "REGEX";
type OrgRole = "STUDENT" | "TEACHER" | "ORG_ADMIN";

type ConfigSummary = { id: string; provider: string };

type RoleMappingWithConfig = {
  id: string;
  ssoConfigId: string;
  attribute: string;
  operator: MappingOperator;
  value: string;
  role: OrgRole;
  priority: number;
  ssoConfig: { id: string; provider: string };
};

interface RoleMappingListProps {
  organizationId: string;
  configs: ConfigSummary[];
  roleMappings: RoleMappingWithConfig[];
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

const OPERATOR_LABELS: Record<MappingOperator, string> = {
  EQUALS: "Equals",
  CONTAINS: "Contains",
  STARTS_WITH: "Starts with",
  REGEX: "Regex",
};

const ROLE_LABELS: Record<OrgRole, string> = {
  STUDENT: "Student",
  TEACHER: "Teacher",
  ORG_ADMIN: "Org Admin",
};

// ── Component ────────────────────────────────────────────────────────────────

export function RoleMappingList({
  organizationId: _organizationId,
  configs,
  roleMappings,
  apiBasePath,
}: RoleMappingListProps) {
  const router = useRouter();
  const [addOpen, setAddOpen] = useState(false);
  const [editMapping, setEditMapping] = useState<RoleMappingWithConfig | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RoleMappingWithConfig | null>(null);
  const [deleting, setDeleting] = useState(false);

  const apiBase = apiBasePath ?? "/api/admin/sso";
  const hasConfigs = configs.length > 0;

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await fetch(`${apiBase}/role-mappings/${deleteTarget.id}`, {
        method: "DELETE",
      });
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
      router.refresh();
    }
  }

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Role Mappings</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            Map IdP attributes to organization roles. Rules are evaluated in
            priority order (highest first).
          </p>
        </div>
        <Button
          size="sm"
          sound="swoosh"
          disabled={!hasConfigs}
          onClick={() => setAddOpen(true)}
        >
          Add Rule
        </Button>
      </div>

      {/* Empty state */}
      {roleMappings.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center">
            {hasConfigs ? (
              <>
                <p className="text-sm text-muted-foreground">
                  No role mapping rules configured yet.
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  sound="swoosh"
                  className="mt-4"
                  onClick={() => setAddOpen(true)}
                >
                  Add your first rule
                </Button>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                Configure an SSO provider first before adding role mappings.
              </p>
            )}
          </CardContent>
        </Card>
      ) : (
        <div className="rounded-md border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-[80px]">Priority</TableHead>
                <TableHead>Attribute</TableHead>
                <TableHead className="w-[120px]">Operator</TableHead>
                <TableHead>Value</TableHead>
                <TableHead className="w-[120px]">Role</TableHead>
                <TableHead className="w-[120px]">Provider</TableHead>
                <TableHead className="w-[100px] text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {roleMappings.map((mapping) => (
                <TableRow key={mapping.id}>
                  <TableCell>
                    <Badge variant="secondary">{mapping.priority}</Badge>
                  </TableCell>
                  <TableCell className="font-mono text-sm">
                    {mapping.attribute}
                  </TableCell>
                  <TableCell className="text-sm">
                    {OPERATOR_LABELS[mapping.operator]}
                  </TableCell>
                  <TableCell className="font-mono text-sm">
                    {mapping.value}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {ROLE_LABELS[mapping.role] ?? mapping.role}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {providerLabel(mapping.ssoConfig.provider)}
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setEditMapping(mapping)}
                      >
                        Edit
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(mapping)}
                      >
                        Delete
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/* Add dialog */}
      <RoleMappingForm
        open={addOpen}
        onOpenChange={setAddOpen}
        configs={configs}
        onSuccess={() => router.refresh()}
        apiBasePath={apiBase}
      />

      {/* Edit dialog */}
      {editMapping ? (
        <RoleMappingForm
          open={true}
          onOpenChange={(open) => {
            if (!open) setEditMapping(null);
          }}
          configs={configs}
          mapping={editMapping}
          onSuccess={() => {
            setEditMapping(null);
            router.refresh();
          }}
          apiBasePath={apiBase}
        />
      ) : null}

      {/* Delete confirmation */}
      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete role mapping?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove the rule that maps{" "}
              <span className="font-mono">{deleteTarget?.attribute}</span>{" "}
              {deleteTarget ? OPERATOR_LABELS[deleteTarget.operator].toLowerCase() : ""}{" "}
              <span className="font-mono">{deleteTarget?.value}</span> to{" "}
              <strong>
                {deleteTarget ? (ROLE_LABELS[deleteTarget.role] ?? deleteTarget.role) : ""}
              </strong>
              . This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => void handleDelete()}
              disabled={deleting}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleting ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
