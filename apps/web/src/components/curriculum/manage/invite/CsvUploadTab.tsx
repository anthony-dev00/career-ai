"use client";

import * as React from "react";
import Link from "next/link";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { isValidEmail } from "@/lib/curriculum/students-helpers";
import { parseIddCell } from "@/lib/invites/template";
import { STAFF_MANAGE_BASE } from "@/components/curriculum/manage/staff/staff-nav";
import type { BulkResultSummary } from "./types";

interface CsvUploadTabProps {
  isOrgAdmin: boolean;
}

type Role = "STUDENT" | "TEACHER" | "ORG_ADMIN";
type CsvEntry = { email: string; role: Role; name?: string; isIDD?: boolean };

const IDD_ALIASES = new Set(["idd", "is idd", "is_idd"]);
const FIRST_NAME_ALIASES = new Set(["firstname", "first name", "first_name", "given name"]);
const LAST_NAME_ALIASES = new Set(["lastname", "last name", "last_name", "surname", "family name"]);

type ParseCsvResult = { entries: CsvEntry[]; iddColumnFound: boolean };

function parseCsvInvites(text: string): ParseCsvResult {
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  if (lines.length === 0) return { entries: [], iddColumnFound: false };

  const splitLine = (line: string) =>
    line.split(",").map((p) => p.trim().replace(/^["']|["']$/g, ""));

  const headerCells = splitLine(lines[0]!).map((h) =>
    h.toLowerCase().replace(/\s+/g, " "),
  );
  const hasHeader = headerCells.some(
    (h) => h === "email" || h === "e-mail" || h.includes("email"),
  );

  let emailIdx = 0, roleIdx = -1, iddIdx = -1, firstNameIdx = -1, lastNameIdx = -1, nameIdx = -1;
  if (hasHeader) {
    emailIdx = headerCells.findIndex(
      (h) => h === "email" || h === "e-mail" || h.includes("email"),
    );
    if (emailIdx === -1) emailIdx = 0;
    roleIdx = headerCells.findIndex((h) => h === "role");
    iddIdx = headerCells.findIndex((h) => IDD_ALIASES.has(h));
    firstNameIdx = headerCells.findIndex((h) => FIRST_NAME_ALIASES.has(h));
    lastNameIdx = headerCells.findIndex((h) => LAST_NAME_ALIASES.has(h));
    nameIdx = headerCells.findIndex((h) => h === "name");
  }

  const dataLines = hasHeader ? lines.slice(1) : lines;
  const validRoles = new Set(["STUDENT", "TEACHER", "ORG_ADMIN"]);

  const entries = dataLines
    .map((line) => {
      const parts = splitLine(line);
      const email = parts[emailIdx] ?? "";
      const rawRole = (hasHeader && roleIdx >= 0 ? parts[roleIdx] : parts[1] ?? "").toUpperCase();
      const role: Role = validRoles.has(rawRole) ? (rawRole as Role) : "STUDENT";
      const firstName = (firstNameIdx >= 0 ? parts[firstNameIdx] ?? "" : "").trim();
      const lastName = (lastNameIdx >= 0 ? parts[lastNameIdx] ?? "" : "").trim();
      const singleName = (hasHeader && nameIdx >= 0 ? parts[nameIdx] ?? "" : "").trim();
      const name = [firstName, lastName].filter(Boolean).join(" ") || singleName || undefined;
      const isIDD = iddIdx >= 0 ? parseIddCell(parts[iddIdx]) : undefined;
      return { email, role, name, isIDD };
    })
    .filter((entry) => entry.email.length > 0);

  return { entries, iddColumnFound: iddIdx >= 0 };
}

export function CsvUploadTab({ isOrgAdmin }: CsvUploadTabProps) {
  const [entries, setEntries] = React.useState<CsvEntry[]>([]);
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [emailErrors, setEmailErrors] = React.useState<string[]>([]);
  const [iddColumnMissing, setIddColumnMissing] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [result, setResult] = React.useState<BulkResultSummary | null>(null);
  const [dragActive, setDragActive] = React.useState(false);

  function reset() {
    setEntries([]);
    setFileName(null);
    setEmailErrors([]);
    setIddColumnMissing(false);
    setResult(null);
  }

  function processFile(file: File) {
    setFileName(file.name);
    setEmailErrors([]);
    setIddColumnMissing(false);
    setResult(null);
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = ev.target?.result as string;
      const { entries: parsed, iddColumnFound } = parseCsvInvites(text);
      setEntries(parsed);
      setIddColumnMissing(!iddColumnFound);
    };
    reader.readAsText(file);
  }

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    processFile(file);
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(true);
  }

  function handleDragLeave(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  }

  async function handleSubmit() {
    if (entries.length === 0) return;
    const seen = new Set<string>();
    const deduped = entries.filter((e) => {
      const key = e.email.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    const invalid = deduped.filter((e) => !isValidEmail(e.email));
    if (invalid.length > 0) {
      setEmailErrors(invalid.map((e) => e.email));
      return;
    }
    setEmailErrors([]);
    setLoading(true);
    try {
      const invites = deduped.map((e) => {
        const role = isOrgAdmin ? e.role : ("STUDENT" as const);
        return {
          email: e.email,
          role,
          ...(e.name ? { name: e.name } : {}),
          ...(role === "STUDENT" && e.isIDD !== undefined ? { isIDD: e.isIDD } : {}),
        };
      });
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
            Upload Another File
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
      <div>
        <label className="text-sm font-medium">Upload CSV</label>
        <p className="text-xs text-muted-foreground mt-1">
          CSV with columns:{" "}
          <code className="bg-muted px-1.5 py-0.5 rounded text-foreground font-mono">email</code>
          {isOrgAdmin && (
            <>
              ,{" "}
              <code className="bg-muted px-1.5 py-0.5 rounded text-foreground font-mono">role</code>{" "}
              <span className="text-muted-foreground/70">(STUDENT, TEACHER, or ORG_ADMIN)</span>
            </>
          )}
          ,{" "}
          <code className="bg-muted px-1.5 py-0.5 rounded text-foreground font-mono">IDD</code>{" "}
          <span className="text-muted-foreground/70">(students only — true/yes/1)</span>
        </p>
        <a
          href="/api/invites/template?role=STUDENT&format=csv"
          className="text-xs text-primary hover:underline mt-1 inline-block"
        >
          Download student template
        </a>
      </div>

      <label
        className={`flex flex-col items-center gap-2 cursor-pointer rounded-lg border-2 border-dashed px-4 py-10 text-sm text-muted-foreground transition-colors justify-center ${
          dragActive
            ? "border-primary bg-primary/5"
            : "border-border bg-muted/30 hover:border-primary/40 hover:bg-primary/5"
        }`}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        <div className={`flex h-10 w-10 items-center justify-center rounded-full transition-colors ${dragActive ? "bg-primary/20" : "bg-primary/10"}`}>
          <Upload className="h-5 w-5 text-primary" />
        </div>
        <span className="font-medium text-foreground">
          {dragActive ? "Drop to upload" : (fileName ?? "Choose or drag a CSV file")}
        </span>
        <span className="text-xs text-muted-foreground">Up to 500 rows per upload.</span>
        <input
          type="file"
          accept=".csv,text/csv"
          className="sr-only"
          onChange={handleFile}
          disabled={loading}
        />
      </label>

      {entries.length > 0 && (
        <p className="text-xs text-muted-foreground">
          {entries.length} entr{entries.length !== 1 ? "ies" : "y"} parsed from {fileName}
        </p>
      )}

      {emailErrors.length > 0 && (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive space-y-0.5">
          <p className="font-medium">Invalid email format:</p>
          {emailErrors.map((e) => (
            <p key={e} className="font-mono">{e}</p>
          ))}
        </div>
      )}

      {iddColumnMissing && entries.some((e) => e.role === "STUDENT") && (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <p className="font-medium">IDD column is required for student rows.</p>
          <p className="mt-0.5 text-destructive/80">
            Add an <span className="font-mono">IDD</span> column (true/yes/1 or false/no/0).{" "}
            <a href="/api/invites/template?role=STUDENT&format=csv" className="underline">
              Download the student template
            </a>{" "}
            to see the expected format.
          </p>
        </div>
      )}

      {!isOrgAdmin && (
        <p className="text-xs text-muted-foreground">
          Teachers can only invite students.
        </p>
      )}

      <div className="pt-2">
        <Button
          onClick={handleSubmit}
          disabled={loading || entries.length === 0 || (iddColumnMissing && entries.some((e) => e.role === "STUDENT"))}
          className="gap-2"
        >
          <Upload className="h-4 w-4" />
          {loading
            ? "Sending…"
            : `Send ${entries.length} Invite${entries.length !== 1 ? "s" : ""}`}
        </Button>
      </div>
    </div>
  );
}
