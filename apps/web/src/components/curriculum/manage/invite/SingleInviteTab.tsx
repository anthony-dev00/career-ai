"use client";

import * as React from "react";
import Link from "next/link";
import { Mail, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { STAFF_MANAGE_BASE } from "@/components/curriculum/manage/staff/staff-nav";

interface SingleInviteTabProps {
  isOrgAdmin: boolean;
}

type Role = "STUDENT" | "TEACHER" | "ORG_ADMIN";

export function SingleInviteTab({ isOrgAdmin }: SingleInviteTabProps) {
  const [email, setEmail] = React.useState("");
  const [name, setName] = React.useState("");
  const [role, setRole] = React.useState<Role>("STUDENT");
  const [isIDD, setIsIDD] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [lastSent, setLastSent] = React.useState<string | null>(null);

  const resolvedRole: Role = isOrgAdmin ? role : "STUDENT";
  const showIDD = !isOrgAdmin || resolvedRole === "STUDENT";

  async function handleSubmit() {
    const trimmed = email.trim();
    if (!trimmed) return;
    setLoading(true);
    try {
      const res = await fetch("/api/curriculum/manage/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: trimmed,
          role: resolvedRole,
          name: name.trim() || undefined,
          isIDD: resolvedRole === "STUDENT" ? isIDD : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 409) {
          toast.error("This email is already in your organization");
        } else {
          toast.error(data.error ?? "Failed to send invite");
        }
        return;
      }
      toast.success(`Invite sent to ${trimmed}`);
      setLastSent(trimmed);
      setEmail("");
      setName("");
      setRole("STUDENT");
      setIsIDD(false);
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4 max-w-md">
      <div className="space-y-2">
        <label className="text-sm font-medium">Email address</label>
        <Input
          type="email"
          placeholder="jane@school.edu"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSubmit()}
          disabled={loading}
          className="border-border"
        />
      </div>

      <div className="space-y-2">
        <label className="text-sm font-medium">
          Name{" "}
          <span className="text-muted-foreground font-normal">(optional)</span>
        </label>
        <Input
          type="text"
          placeholder="Jane Smith"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={loading}
          className="border-border"
        />
      </div>

      {isOrgAdmin && (
        <div className="space-y-2">
          <label className="text-sm font-medium">Role</label>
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

      {!isOrgAdmin && (
        <p className="text-xs text-muted-foreground">
          Teachers can only invite students.
        </p>
      )}

      {showIDD && (
        <div className="flex items-start justify-between gap-3 rounded-md border border-border/60 bg-muted/30 p-3">
          <div className="space-y-0.5">
            <label htmlFor="single-idd" className="text-sm font-medium">
              IDD student
            </label>
            <p className="text-xs text-muted-foreground">
              Toggle on if this student has an Intellectual or Developmental
              Disability accommodation.
            </p>
          </div>
          <Switch
            id="single-idd"
            checked={isIDD}
            onCheckedChange={setIsIDD}
            disabled={loading}
          />
        </div>
      )}

      <div className="pt-2 space-y-3">
        <Button
          onClick={handleSubmit}
          disabled={loading || !email.trim()}
          className="gap-2"
        >
          <Mail className="h-4 w-4" />
          {loading ? "Sending…" : "Send Invite"}
        </Button>

        {lastSent && (
          <p className="text-xs text-emerald-600 flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            <span>
              Invited {lastSent} ·{" "}
              <Link
                href={`${STAFF_MANAGE_BASE}/members?tab=pending&invited=${encodeURIComponent(lastSent)}`}
                className="underline underline-offset-2 hover:no-underline"
              >
                View pending →
              </Link>
            </span>
          </p>
        )}
      </div>
    </div>
  );
}
