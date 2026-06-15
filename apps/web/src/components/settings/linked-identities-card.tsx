"use client";

import * as React from "react";
import { Link2Icon, Loader2, Trash2Icon } from "lucide-react";
import toast from "react-hot-toast";
import { playError } from "@/lib/sound";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { providerLabel } from "@/lib/sso/provider-paths";

type SsoIdentity = {
  id: string;
  provider: string;
  email: string;
  linkedAt: string;
  lastLoginAt: string | null;
};

export function LinkedIdentitiesCard() {
  const [identities, setIdentities] = React.useState<SsoIdentity[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [unlinkTarget, setUnlinkTarget] = React.useState<SsoIdentity | null>(null);
  const [unlinking, setUnlinking] = React.useState(false);

  const loadIdentities = React.useCallback(async () => {
    try {
      const res = await fetch("/api/user/sso/identities");
      if (!res.ok) throw new Error("Failed to load");
      const data = (await res.json()) as { identities: SsoIdentity[] };
      setIdentities(data.identities);
    } catch {
      toast.error("Unable to load linked accounts.");
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadIdentities();
  }, [loadIdentities]);

  async function handleUnlink() {
    if (!unlinkTarget) return;
    setUnlinking(true);
    try {
      const res = await fetch(`/api/user/sso/identities/${unlinkTarget.id}`, {
        method: "DELETE",
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        toast.error(body.error ?? "Failed to unlink account.");
        return;
      }

      playError();
      toast.success(`${providerLabel(unlinkTarget.provider)} account unlinked.`);
      setIdentities((prev) => prev.filter((i) => i.id !== unlinkTarget.id));
    } catch {
      toast.error("An unexpected error occurred.");
    } finally {
      setUnlinking(false);
      setUnlinkTarget(null);
    }
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Link2Icon className="h-5 w-5 text-primary" />
            Linked SSO Accounts
          </CardTitle>
          <CardDescription>
            SSO accounts linked to your ThorneAI profile for single sign-on
            access.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Loading...
            </div>
          ) : identities.length === 0 ? (
            <p className="py-4 text-sm text-muted-foreground">
              No SSO accounts linked. If your organization has SSO enabled,
              you can link your account from the dashboard banner.
            </p>
          ) : (
            <div className="space-y-3">
              {identities.map((identity) => (
                <div
                  key={identity.id}
                  className="flex items-center justify-between rounded-lg border border-border p-4"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">
                        {providerLabel(identity.provider)}
                      </span>
                      <Badge variant="secondary" className="text-xs">
                        {identity.provider}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {identity.email}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Linked{" "}
                      {new Date(identity.linkedAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setUnlinkTarget(identity)}
                  >
                    <Trash2Icon className="mr-1 h-4 w-4" />
                    Unlink
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog
        open={!!unlinkTarget}
        onOpenChange={(open) => {
          if (!open) setUnlinkTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Unlink SSO account?</AlertDialogTitle>
            <AlertDialogDescription>
              This will remove the link between your ThorneAI account and your{" "}
              <span className="font-medium">
                {unlinkTarget ? providerLabel(unlinkTarget.provider) : ""}
              </span>{" "}
              account ({unlinkTarget?.email}). You&apos;ll need to re-link if
              you want to use SSO again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={unlinking}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleUnlink}
              disabled={unlinking}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {unlinking ? "Unlinking..." : "Unlink"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
