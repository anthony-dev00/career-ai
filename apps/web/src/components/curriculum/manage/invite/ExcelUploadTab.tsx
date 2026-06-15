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

interface ExcelUploadTabProps {
  isOrgAdmin: boolean;
}

type Role = "STUDENT" | "TEACHER" | "ORG_ADMIN";
type ExcelEntry = { email: string; role: Role; name?: string; isIDD?: boolean };

const IDD_ALIASES = new Set(["idd", "is idd", "is_idd"]);

export function ExcelUploadTab({ isOrgAdmin }: ExcelUploadTabProps) {
  const [entries, setEntries] = React.useState<ExcelEntry[]>([]);
  const [fileName, setFileName] = React.useState<string | null>(null);
  const [parseError, setParseError] = React.useState<string | null>(null);
  const [iddColumnMissing, setIddColumnMissing] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [result, setResult] = React.useState<BulkResultSummary | null>(null);
  const [dragActive, setDragActive] = React.useState(false);

  function reset() {
    setEntries([]);
    setFileName(null);
    setParseError(null);
    setIddColumnMissing(false);
    setResult(null);
  }

  async function processFile(file: File) {
    setFileName(file.name);
    setParseError(null);
    setIddColumnMissing(false);
    setEntries([]);
    setResult(null);
    try {
      const buffer = await file.arrayBuffer();
      const XLSX = await import("xlsx");
      const wb = XLSX.read(buffer, { type: "array" });
      const sheetName = wb.SheetNames[0];
      if (!sheetName) { setParseError("No sheets found in file."); return; }
      const ws = wb.Sheets[sheetName];
      if (!ws) { setParseError("Could not read sheet."); return; }
      const rows = XLSX.utils.sheet_to_json(ws, { defval: "" }) as Record<string, unknown>[];
      // Detect IDD column from header keys of the first row
      const iddColumnFound = rows.length > 0 && Object.keys(rows[0]!).some((k) =>
        IDD_ALIASES.has(k.toLowerCase().replace(/\s+/g, " ")),
      );
      setIddColumnMissing(!iddColumnFound);
      const validRoles = new Set(["STUDENT", "TEACHER", "ORG_ADMIN"]);
      const parsed: ExcelEntry[] = rows
        .map((row) => {
          const email = String(row["email"] ?? row["Email"] ?? row["EMAIL"] ?? "").trim();
          const rawRole = String(row["role"] ?? row["Role"] ?? row["ROLE"] ?? "").trim().toUpperCase();
          const role: Role = validRoles.has(rawRole) ? (rawRole as Role) : "STUDENT";
          // Support both template columns (firstName/lastName) and a legacy "name" column
          const firstName = String(row["firstName"] ?? row["FirstName"] ?? row["first name"] ?? row["First Name"] ?? "").trim();
          const lastName = String(row["lastName"] ?? row["LastName"] ?? row["last name"] ?? row["Last Name"] ?? "").trim();
          const legacyName = String(row["name"] ?? row["Name"] ?? row["NAME"] ?? "").trim();
          const name = ([firstName, lastName].filter(Boolean).join(" ") || legacyName) || undefined;
          const iddKey = Object.keys(row).find((k) =>
            IDD_ALIASES.has(k.toLowerCase().replace(/\s+/g, " ")),
          );
          const isIDD = iddKey !== undefined ? parseIddCell(row[iddKey]) : undefined;
          return { email, role, name, isIDD };
        })
        .filter((entry) => entry.email.length > 0);
      setEntries(parsed);
    } catch {
      setParseError("Failed to parse the file. Please check it's a valid Excel file.");
    }
  }

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    await processFile(file);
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

  async function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file) await processFile(file);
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
      setParseError(`Invalid emails: ${invalid.map((e) => e.email).join(", ")}`);
      return;
    }
    setParseError(null);

    if (deduped.length > 100) {
      setLoading(true);
      try {
        const invites = deduped.map((e) => {
          const role = isOrgAdmin ? e.role : ("STUDENT" as const);
          return {
            email: e.email,
            role,
            name: e.name,
            ...(role === "STUDENT" && e.isIDD !== undefined ? { isIDD: e.isIDD } : {}),
          };
        });
        const res = await fetch("/api/curriculum/manage/members/import", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ invites }),
        });
        const data = await res.json();
        if (!res.ok) {
          toast.error(data.error ?? "Failed to import members");
          return;
        }
        const { sent, alreadyExists, failed } = (
          data as { summary: { sent: number; alreadyExists: number; failed: number; total: number } }
        ).summary;
        const parts: string[] = [];
        if (sent > 0) parts.push(`${sent} invite${sent !== 1 ? "s" : ""} sent`);
        if (alreadyExists > 0) parts.push(`${alreadyExists} already exist`);
        if (failed > 0) parts.push(`${failed} failed`);
        if (parts.length > 0) toast.info(parts.join(". ") + ".");
        reset();
      } catch {
        toast.error("Something went wrong. Please try again.");
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      const invites = deduped.map((e) => {
        const role = isOrgAdmin ? e.role : ("STUDENT" as const);
        return {
          email: e.email,
          role,
          name: e.name,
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
        <label className="text-sm font-medium">Upload Excel File</label>
        <p className="text-xs text-muted-foreground mt-1">
          Accepts{" "}
          <code className="bg-muted px-1.5 py-0.5 rounded text-foreground font-mono">.xlsx</code>{" "}
          or{" "}
          <code className="bg-muted px-1.5 py-0.5 rounded text-foreground font-mono">.xls</code>.
          Columns:{" "}
          <code className="bg-muted px-1.5 py-0.5 rounded text-foreground font-mono">email</code>
          {isOrgAdmin && (
            <>
              ,{" "}
              <code className="bg-muted px-1.5 py-0.5 rounded text-foreground font-mono">role</code>{" "}
              <span className="text-muted-foreground/70">(STUDENT, TEACHER, or ORG_ADMIN)</span>,{" "}
              <code className="bg-muted px-1.5 py-0.5 rounded text-foreground font-mono">name</code>{" "}
              <span className="text-muted-foreground/70">(optional)</span>
            </>
          )}
          ,{" "}
          <code className="bg-muted px-1.5 py-0.5 rounded text-foreground font-mono">IDD</code>{" "}
          <span className="text-muted-foreground/70">(students only — true/yes/1)</span>
        </p>
        <a
          href="/api/invites/template?role=STUDENT&format=xlsx"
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
          {dragActive ? "Drop to upload" : (fileName ?? "Choose or drag an Excel file")}
        </span>
        <span className="text-xs text-muted-foreground">Up to 500 rows per upload.</span>
        <input
          type="file"
          accept=".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
          className="sr-only"
          onChange={handleFile}
          disabled={loading}
        />
      </label>

      {entries.length > 0 && !parseError && (
        <>
          <p className="text-xs text-muted-foreground">
            {entries.length} entr{entries.length !== 1 ? "ies" : "y"} parsed from {fileName}
          </p>
          <div className="max-h-48 overflow-y-auto rounded-md border border-border text-xs">
            <table className="w-full">
              <thead className="bg-muted/50 sticky top-0">
                <tr>
                  <th className="px-3 py-1.5 text-left font-medium text-muted-foreground">Email</th>
                  {isOrgAdmin && (
                    <th className="px-3 py-1.5 text-left font-medium text-muted-foreground">Role</th>
                  )}
                  {isOrgAdmin && (
                    <th className="px-3 py-1.5 text-left font-medium text-muted-foreground">Name</th>
                  )}
                  <th className="px-3 py-1.5 text-left font-medium text-muted-foreground">IDD</th>
                </tr>
              </thead>
              <tbody>
                {entries.slice(0, 50).map((entry, i) => (
                  <tr key={i} className={i % 2 === 0 ? "bg-background" : "bg-muted/20"}>
                    <td className="px-3 py-1 font-mono">{entry.email}</td>
                    {isOrgAdmin && (
                      <td className="px-3 py-1 text-muted-foreground">{entry.role}</td>
                    )}
                    {isOrgAdmin && (
                      <td className="px-3 py-1 text-muted-foreground">{entry.name ?? "—"}</td>
                    )}
                    <td className="px-3 py-1 text-muted-foreground">
                      {entry.role === "STUDENT" ? (entry.isIDD ? "Yes" : "No") : "—"}
                    </td>
                  </tr>
                ))}
                {entries.length > 50 && (
                  <tr>
                    <td
                      colSpan={isOrgAdmin ? 4 : 2}
                      className="px-3 py-1.5 text-center text-muted-foreground"
                    >
                      … and {entries.length - 50} more
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {parseError && (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {parseError}
        </div>
      )}

      {iddColumnMissing && entries.some((e) => e.role === "STUDENT") && (
        <div className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          <p className="font-medium">IDD column is required for student rows.</p>
          <p className="mt-0.5 text-destructive/80">
            Add an <span className="font-mono">IDD</span> column (true/yes/1 or false/no/0).{" "}
            <a href="/api/invites/template?role=STUDENT&format=xlsx" className="underline">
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
          disabled={loading || entries.length === 0 || !!parseError || (iddColumnMissing && entries.some((e) => e.role === "STUDENT"))}
          className="gap-2"
        >
          <Upload className="h-4 w-4" />
          {loading
            ? "Sending…"
            : `Import ${entries.length} Member${entries.length !== 1 ? "s" : ""}`}
        </Button>
      </div>
    </div>
  );
}
