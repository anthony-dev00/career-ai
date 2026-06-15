"use client";

/**
 * Shared bulk-invite UI used by all three portals (platform admin, org admin,
 * teacher). The set of role tabs the component renders is driven by the
 * `allowedRoles` prop — the parent passes the subset its actor is allowed to
 * invite (server-side enforces the same set, this is just UX).
 *
 *   Platform admin → ["STUDENT", "TEACHER", "ORG_ADMIN"] + organizationId prop
 *   Org admin      → ["STUDENT", "TEACHER", "ORG_ADMIN"] (no orgId — server
 *                    forces session org)
 *   Teacher        → ["STUDENT"]
 *
 * Posts to `/api/invites/bulk` as multipart/form-data. Response shape:
 *   { data: { results: [...row outcomes], summary: {...counts} } }
 *
 * The IDD column is mentioned only on the STUDENT tab — TEACHER / ORG_ADMIN
 * templates don't carry the field at all.
 */
import { useCallback, useMemo, useState } from "react";
import { Download, FileSpreadsheet, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { IDD_TRUTHY_VALUES, type InviteRole } from "@/lib/invites/template";

const ROLE_LABEL: Record<InviteRole, string> = {
  STUDENT: "Students",
  TEACHER: "Teachers",
  ORG_ADMIN: "Org admins",
};

type RowOutcome = {
  rowNumber: number;
  email: string;
  status: "sent" | "already_member" | "skipped_invalid" | "forbidden_domain" | "error";
  message?: string;
};

type BulkResponse = {
  data?: {
    results: RowOutcome[];
    summary: {
      sent: number;
      alreadyMember: number;
      skipped: number;
      forbiddenDomain: number;
      errored: number;
      total: number;
    };
  };
  error?: string;
};

export type BulkInviteCardProps = {
  /// Roles this actor is permitted to invite. Order is preserved in the
  /// tab list. Empty array hides the card entirely (the parent shouldn't
  /// render us in that case but we no-op defensively).
  allowedRoles: InviteRole[];
  /// Required for platform-admin uploads — the targeted tenant org. Org
  /// admins and teachers omit this; the server force-scopes to their
  /// session org.
  organizationId?: string;
  /// Called once per successful upload so the parent can refresh member
  /// listings, audit feeds, etc.
  onComplete?: () => void;
  /// Render without the outer Card chrome so the caller can drop the
  /// component into its own section/tab.
  embedded?: boolean;
};

function downloadHref(role: InviteRole, format: "csv" | "xlsx"): string {
  const params = new URLSearchParams({ role, format });
  return `/api/invites/template?${params.toString()}`;
}

export function BulkInviteCard({
  allowedRoles,
  organizationId,
  onComplete,
  embedded = false,
}: BulkInviteCardProps) {
  const [activeRole, setActiveRole] = useState<InviteRole>(
    allowedRoles[0] ?? "STUDENT",
  );
  const [file, setFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [response, setResponse] = useState<BulkResponse["data"] | null>(null);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const truthyHint = useMemo(() => IDD_TRUTHY_VALUES.join(", "), []);

  const onUpload = useCallback(async () => {
    if (!file) {
      toast.error("Choose a file first.");
      return;
    }
    setIsUploading(true);
    setErrorBanner(null);
    setResponse(null);
    try {
      const form = new FormData();
      form.append("file", file);
      form.append("role", activeRole);
      if (organizationId) form.append("organizationId", organizationId);
      const res = await fetch("/api/invites/bulk", {
        method: "POST",
        body: form,
      });
      const body = (await res.json().catch(() => ({}))) as BulkResponse;
      if (!res.ok) {
        const msg = body.error ?? "Upload failed.";
        setErrorBanner(msg);
        toast.error(msg);
        return;
      }
      setResponse(body.data ?? null);
      const sent = body.data?.summary.sent ?? 0;
      toast.success(`${sent} invite${sent === 1 ? "" : "s"} sent.`);
      onComplete?.();
    } catch (err) {
      const msg = (err as Error).message ?? "Upload failed.";
      setErrorBanner(msg);
      toast.error(msg);
    } finally {
      setIsUploading(false);
    }
  }, [activeRole, file, organizationId, onComplete]);

  if (allowedRoles.length === 0) return null;

  const body = (
    <div className="space-y-4">
      <Tabs
          value={activeRole}
          onValueChange={(v) => {
            setActiveRole(v as InviteRole);
            setResponse(null);
            setErrorBanner(null);
            setFile(null);
          }}
        >
          <TabsList>
            {allowedRoles.map((role) => (
              <TabsTrigger key={role} value={role}>
                {ROLE_LABEL[role]}
              </TabsTrigger>
            ))}
          </TabsList>
          {allowedRoles.map((role) => (
            <TabsContent key={role} value={role} className="space-y-3 pt-3">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="text-muted-foreground">Reference file:</span>
                <Button asChild variant="outline" size="sm">
                  <a href={downloadHref(role, "csv")}>
                    <Download className="mr-1 size-3.5" />
                    CSV
                  </a>
                </Button>
                <Button asChild variant="outline" size="sm">
                  <a href={downloadHref(role, "xlsx")}>
                    <FileSpreadsheet className="mr-1 size-3.5" />
                    Excel
                  </a>
                </Button>
              </div>
              {role === "STUDENT" ? (
                <span className="text-xs text-muted-foreground">
                  IDD column accepts <Badge variant="secondary">{truthyHint}</Badge>{" "}
                  — anything else counts as not IDD.
                </span>
              ) : null}
              <label className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-muted-foreground/40 bg-muted/30 px-4 py-8 text-sm hover:border-primary/60">
                <FileSpreadsheet className="size-6 text-muted-foreground" />
                <span className="font-medium">
                  {file ? file.name : "Choose a CSV or Excel file"}
                </span>
                <span className="text-xs text-muted-foreground">
                  Up to 500 rows per upload.
                </span>
                <input
                  type="file"
                  accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  className="hidden"
                  onChange={(e) => {
                    const next = e.target.files?.[0] ?? null;
                    setFile(next);
                    setResponse(null);
                    setErrorBanner(null);
                  }}
                />
              </label>
              <div className="flex justify-end">
                <Button
                  onClick={onUpload}
                  disabled={!file || isUploading}
                  type="button"
                >
                  {isUploading ? (
                    <>
                      <Loader2 className="mr-1 size-3.5 animate-spin" />
                      Sending invites...
                    </>
                  ) : (
                    `Send ${ROLE_LABEL[role].toLowerCase()} invites`
                  )}
                </Button>
              </div>
            </TabsContent>
          ))}
        </Tabs>

        {errorBanner ? (
          <Alert variant="destructive">
            <AlertTitle>Upload failed</AlertTitle>
            <AlertDescription>{errorBanner}</AlertDescription>
          </Alert>
        ) : null}

        {response ? (
          <div className="space-y-2 rounded-md border bg-muted/30 p-3">
            <div className="flex flex-wrap gap-2 text-xs">
              <Badge variant="default">{response.summary.sent} sent</Badge>
              {response.summary.alreadyMember > 0 ? (
                <Badge variant="secondary">
                  {response.summary.alreadyMember} already a member
                </Badge>
              ) : null}
              {response.summary.skipped > 0 ? (
                <Badge variant="outline">
                  {response.summary.skipped} skipped (invalid row)
                </Badge>
              ) : null}
              {response.summary.forbiddenDomain > 0 ? (
                <Badge variant="destructive">
                  {response.summary.forbiddenDomain} blocked by SSO domain
                </Badge>
              ) : null}
              {response.summary.errored > 0 ? (
                <Badge variant="destructive">
                  {response.summary.errored} errored
                </Badge>
              ) : null}
            </div>
            {response.results.some((r) => r.status !== "sent") ? (
              <details className="text-xs">
                <summary className="cursor-pointer text-muted-foreground">
                  Per-row details
                </summary>
                <ul className="mt-2 space-y-1">
                  {response.results.map((r, i) => (
                    <li key={`${r.rowNumber}-${i}`}>
                      <span className="text-muted-foreground">
                        row {r.rowNumber}:
                      </span>{" "}
                      <span className="font-mono">{r.email || "—"}</span>{" "}
                      <span>
                        {r.status === "sent" ? "✓ sent" : `✗ ${r.status}`}
                      </span>
                      {r.message ? (
                        <span className="text-muted-foreground"> — {r.message}</span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </div>
        ) : null}
    </div>
  );

  if (embedded) {
    return body;
  }

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle>Mass invite</CardTitle>
        <CardDescription>
          Upload a CSV or Excel file to invite multiple people at once.
          Download the reference file to see the expected columns.
        </CardDescription>
      </CardHeader>
      <CardContent>{body}</CardContent>
    </Card>
  );
}
