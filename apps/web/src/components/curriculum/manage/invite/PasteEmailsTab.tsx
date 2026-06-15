"use client";

import * as React from "react";
import Link from "next/link";
import { Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { parseEmails, isValidEmail } from "@/lib/curriculum/students-helpers";
import { STAFF_MANAGE_BASE } from "@/components/curriculum/manage/staff/staff-nav";
import type { BulkResultSummary } from "./types";

interface PasteEmailsTabProps {
  isOrgAdmin: boolean;
}

type Role = "STUDENT" | "TEACHER" | "ORG_ADMIN";

export function PasteEmailsTab({ isOrgAdmin }: PasteEmailsTabProps) {
  const [pasteText, setPasteText] = React.useState("");
  const [role, setRole] = React.useState<Role>("STUDENT");
  const [isIDD, setIsIDD] = React.useState(false);
  const [emailErrors, setEmailErrors] = React.useState<string[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [result, setResult] = React.useState<BulkResultSummary | null>(null);

  const resolvedRole: Role = isOrgAdmin ? role : "STUDENT";
  const showIDD = !isOrgAdmin || resolvedRole === "STUDENT";
  const parsedEmails = parseEmails(pasteText);

  function reset() {
    setPasteText("");
    setRole("STUDENT");
    setIsIDD(false);
    setEmailErrors([]);
    setResult(null);
  }

  async function handleSubmit() {
    const seen = new Set<string>();
    const emails = parseEmails(pasteText).filter((e) => {
      const key = e.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const invalid = emails.filter((e) => !isValidEmail(e));
    if (invalid.length > 0) {
      setEmailErrors(invalid);
      return;
    }
    setEmailErrors([]);
    setLoading(true);
    try {
      const invites = emails.map((e) => ({
        email: e,
        role: resolvedRole,
        isIDD: resolvedRole === "STUDENT" ? isIDD : undefined,
      }));
      const res = await fetch("/api/curriculum/manage/invite/bulk", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ invites }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? "Failed to send invites");
        return;
      }
      const summary = (data.data as BulkResultSummary).summary;
      setResult(data.data as BulkResultSummary);
      const parts: string[] = [];
      if (summary.sent > 0) parts.push(`${summary.sent} invite${summary.sent !== 1 ? "s" : ""} sent`);
      if (summary.alreadyExists > 0) parts.push(`${summary.alreadyExists} already exist`);
      if (summary.forbidden > 0) parts.push(`${summary.forbidden} forbidden`);
      if (parts.length > 0) toast.info(parts.join(". ") + ".");
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  if (result) {
    const sentEmails = result.results
      .filter((r) => r.status === "sent")
      .map((r) => r.email)
      .join(",");
    const pendingHref = `${STAFF_MANAGE_BASE}/members?tab=pending${sentEmails ? `&invited=${encodeURIComponent(sentEmails)}` : ""}`;

    return (
      <div className="space-y-4 max-w-md">
        <p className="text-sm font-medium">Results</p>
        <ul className="space-y-1.5 text-sm max-h-72 overflow-y-auto rounded-md border border-border p-3">
          {result.results.map((r) => (
            <li key={r.email} className="flex items-center gap-2">
              <span
                className={
                  r.status === "sent"
                    ? "text-emerald-600 font-mono text-xs"
                    : r.status === "already_exists"
                      ? "text-amber-600 font-mono text-xs"
                      : "text-red-600 font-mono text-xs"
                }
              >
                {r.email}
              </span>
              <span className="text-muted-foreground text-xs">
                {r.status === "sent" && "invited"}
                {r.status === "already_exists" && "already a member"}
                {r.status === "forbidden" && (r.message ?? "forbidden")}
              </span>
            </li>
          ))}
        </ul>
        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" onClick={reset}>
            Send More Invites
          </Button>
          <Button asChild variant="secondary">
            <Link href={pendingHref}>View Pending →</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 max-w-md">
      {isOrgAdmin && (
        <div className="space-y-2">
          <label className="text-sm font-medium">Role for all</label>
          <Select
            value={role}
            onValueChange={(v) => setRole(v as Role)}
            disabled={loading}
          >
            <SelectTrigger className="border-border">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="STUDENT">Student</SelectItem>
              <SelectItem value="TEACHER">Teacher</SelectItem>
              <SelectItem value="ORG_ADMIN">Org Admin</SelectItem>
            </SelectContent>
          </Select>
        </div>
      )}

      <div className="space-y-2">
        <label className="text-sm font-medium">Email addresses</label>
        <Textarea
          className="min-h-[160px] resize-y"
          placeholder={"Enter email addresses, one per line or comma-separated\n\ne.g.\njane@school.edu\nbob@school.edu"}
          value={pasteText}
          onChange={(e) => {
            setPasteText(e.target.value);
            setEmailErrors([]);
          }}
          disabled={loading}
        />
        {emailErrors.length > 0 && (
          <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive space-y-0.5">
            <p className="font-medium">Invalid email format:</p>
            {emailErrors.map((e) => (
              <p key={e} className="font-mono">{e}</p>
            ))}
          </div>
        )}
        {parsedEmails.length > 0 && emailErrors.length === 0 && (
          <p className="text-xs text-muted-foreground">
            {parsedEmails.length} email{parsedEmails.length !== 1 ? "s" : ""} parsed
          </p>
        )}
      </div>

      {!isOrgAdmin && (
        <p className="text-xs text-muted-foreground">
          Teachers can only invite students.
        </p>
      )}

      {showIDD && (
        <div className="flex items-start justify-between gap-3 rounded-md border border-border/60 bg-muted/30 p-3">
          <div className="space-y-0.5">
            <label htmlFor="paste-idd" className="text-sm font-medium">
              Mark all as IDD students
            </label>
            <p className="text-xs text-muted-foreground">
              Applies to every email in the list. Use the file upload tab if
              you need a per-row IDD flag.
            </p>
          </div>
          <Switch
            id="paste-idd"
            checked={isIDD}
            onCheckedChange={setIsIDD}
            disabled={loading}
          />
        </div>
      )}

      <div className="pt-2">
        <Button
          onClick={handleSubmit}
          disabled={loading || parsedEmails.length === 0}
          className="gap-2"
        >
          <Mail className="h-4 w-4" />
          {loading
            ? "Sending…"
            : `Send ${parsedEmails.length} Invite${parsedEmails.length !== 1 ? "s" : ""}`}
        </Button>
      </div>
    </div>
  );
}
