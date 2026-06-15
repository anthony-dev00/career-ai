"use client";

import * as React from "react";
import { LogOutIcon } from "lucide-react";
import toast from "react-hot-toast";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signOut } from "@/lib/auth/client";
import { AccountMigrationDialog } from "./account-migration-dialog";

interface AccountMigrationCardProps {
  orgName: string;
}

export function AccountMigrationCard({ orgName }: AccountMigrationCardProps) {
  const [personalEmail, setPersonalEmail] = React.useState("");
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [migrating, setMigrating] = React.useState(false);

  const emailValid =
    personalEmail.trim().length > 0 && personalEmail.includes("@");

  function handleLeaveClick() {
    if (!emailValid) return;
    setDialogOpen(true);
  }

  async function handleConfirm() {
    setMigrating(true);
    try {
      const res = await fetch("/api/user/migrate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ personalEmail: personalEmail.trim(), confirm: true }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(body.error ?? "Migration failed. Please try again.");
        return;
      }

      toast.success("Account migrated successfully. Signing you out...");

      // Brief delay so the user sees the toast
      await new Promise((resolve) => setTimeout(resolve, 1500));

      await signOut({ callbackUrl: "/auth/signin" });
    } catch {
      toast.error("An unexpected error occurred.");
    } finally {
      setMigrating(false);
      setDialogOpen(false);
    }
  }

  return (
    <>
      <Card className="border-destructive/30">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <LogOutIcon className="h-5 w-5 text-destructive" />
            Leaving this organization?
          </CardTitle>
          <CardDescription>
            If you&apos;re leaving {orgName}, you can migrate your account to a
            personal email. Your session history and data will be preserved.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="migration-email">Personal email address</Label>
            <Input
              id="migration-email"
              type="email"
              value={personalEmail}
              onChange={(e) => setPersonalEmail(e.target.value)}
              placeholder="Your personal email"
              disabled={migrating}
            />
            <p className="text-xs text-muted-foreground">
              Your account email will be updated to this address. You&apos;ll
              use it to sign in after leaving.
            </p>
          </div>
          <Button
            variant="destructive"
            onClick={handleLeaveClick}
            disabled={!emailValid || migrating}
          >
            Leave Organization
          </Button>
        </CardContent>
      </Card>

      <AccountMigrationDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        orgName={orgName}
        personalEmail={personalEmail.trim()}
        migrating={migrating}
        onConfirm={handleConfirm}
      />
    </>
  );
}
