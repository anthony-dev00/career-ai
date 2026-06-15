"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { AddDomainDialog } from "./AddDomainDialog";

// ── Types ────────────────────────────────────────────────────────────────────

type DomainStatus = "PENDING" | "VERIFIED" | "FAILED" | "EXPIRED";

type DomainWithConfig = {
  id: string;
  domain: string;
  verificationToken: string;
  verificationStatus: DomainStatus;
  createdAt: Date;
  ssoConfig: { id: string; provider: string };
};

type ConfigSummary = { id: string; provider: string };

interface DomainListProps {
  organizationId: string;
  domains: DomainWithConfig[];
  configs: ConfigSummary[];
  /**
   * API path prefix for SSO routes — defaults to workspace-admin
   * `/api/admin/sso`. Org-admin pages pass `/api/organization/sso`.
   */
  apiBasePath?: string;
}

function statusBadgeVariant(
  status: DomainStatus,
): "default" | "secondary" | "destructive" | "outline" | "warning" | "success" | undefined {
  if (status === "VERIFIED") return "success";
  if (status === "FAILED") return "destructive";
  if (status === "EXPIRED") return "warning";
  return "secondary";
}

function statusLabel(status: DomainStatus): string {
  if (status === "VERIFIED") return "Verified";
  if (status === "FAILED") return "Failed";
  if (status === "EXPIRED") return "Expired";
  return "Pending";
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

export function DomainList({
  organizationId,
  domains,
  configs,
  apiBasePath,
}: DomainListProps) {
  const router = useRouter();
  const [addOpen, setAddOpen] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DomainWithConfig | null>(null);
  const [deleting, setDeleting] = useState(false);

  const apiBase = apiBasePath ?? "/api/admin/sso";
  const hasConfigs = configs.length > 0;

  async function handleVerify(id: string) {
    setVerifyingId(id);
    try {
      await fetch(`${apiBase}/domains/${id}/verify`, { method: "POST" });
    } finally {
      setVerifyingId(null);
      router.refresh();
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await fetch(`${apiBase}/domains/${deleteTarget.id}`, { method: "DELETE" });
    } finally {
      setDeleting(false);
      setDeleteTarget(null);
      router.refresh();
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-semibold">Domains</h2>
        <Button
          sound="swoosh"
          onClick={() => setAddOpen(true)}
          disabled={!hasConfigs}
          size="sm"
        >
          Add Domain
        </Button>
      </div>

      {!hasConfigs ? (
        <p className="text-sm text-muted-foreground">
          Configure an SSO provider first before adding domains.
        </p>
      ) : domains.length === 0 ? (
        <Card>
          <CardContent className="py-10 text-center">
            <p className="text-sm text-muted-foreground">
              No domains configured. Add a domain to enable email-based SSO routing.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {domains.map((domain) => (
            <Card key={domain.id}>
              <CardHeader className="pb-2">
                <div className="flex items-center justify-between gap-3">
                  <CardTitle className="text-sm font-mono">{domain.domain}</CardTitle>
                  <div className="flex items-center gap-2">
                    <Badge variant={statusBadgeVariant(domain.verificationStatus)}>
                      {statusLabel(domain.verificationStatus)}
                    </Badge>
                    <span className="text-xs text-muted-foreground">
                      via {providerLabel(domain.ssoConfig.provider)}
                    </span>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-3">
                {domain.verificationStatus === "PENDING" && (
                  <div className="rounded-md bg-muted p-3 text-xs font-mono break-all">
                    <p className="text-muted-foreground mb-1 font-sans font-medium not-italic text-[11px] uppercase tracking-wide">
                      DNS TXT record required
                    </p>
                    <p>
                      <span className="text-foreground">
                        _thorneai-verification.{domain.domain}
                      </span>
                      {" "}
                      <span className="text-muted-foreground">TXT</span>
                      {" "}
                      <span className="text-foreground">{domain.verificationToken}</span>
                    </p>
                  </div>
                )}

                {domain.verificationStatus === "FAILED" && (
                  <p className="text-xs text-destructive">
                    Verification failed. Ensure the TXT record is published and try again.
                  </p>
                )}

                <div className="flex items-center gap-2">
                  {(domain.verificationStatus === "PENDING" ||
                    domain.verificationStatus === "FAILED") && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleVerify(domain.id)}
                      disabled={verifyingId === domain.id}
                    >
                      {verifyingId === domain.id ? "Verifying..." : "Verify"}
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={() => setDeleteTarget(domain)}
                  >
                    Delete
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <AddDomainDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        organizationId={organizationId}
        configs={configs}
        onSuccess={() => {
          setAddOpen(false);
          router.refresh();
        }}
        apiBasePath={apiBase}
      />

      <AlertDialog
        open={!!deleteTarget}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null); }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete domain?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently remove{" "}
              <span className="font-mono">{deleteTarget?.domain}</span> and its
              verification record. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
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
