"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AlertTriangle, LogOut, Smartphone } from "lucide-react";
import { toast } from "sonner";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Empty } from "@/components/ui/empty";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export type SessionRow = {
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
  expiresAt: string;
  activeOrganizationId: string | null;
};

type Props = {
  userId: string;
  userName: string;
  sessions: SessionRow[];
};

/**
 * Best-effort user-agent → "Browser on OS" string. We avoid pulling in
 * ua-parser-js for one component; this regex pair handles the desktop
 * browsers that almost always show up in admin sessions, and falls back
 * to "Unknown device" for anything weird (curl, server-side, etc.).
 */
function describeDevice(userAgent: string | null): string {
  if (!userAgent) return "Unknown device";

  let browser = "Browser";
  if (/Edg\//.test(userAgent)) browser = "Edge";
  else if (/Chrome\//.test(userAgent) && !/Chromium/.test(userAgent))
    browser = "Chrome";
  else if (/Safari\//.test(userAgent) && !/Chrome\//.test(userAgent))
    browser = "Safari";
  else if (/Firefox\//.test(userAgent)) browser = "Firefox";

  let os = "Unknown OS";
  if (/Windows NT/.test(userAgent)) os = "Windows";
  else if (/Mac OS X|Macintosh/.test(userAgent)) os = "macOS";
  else if (/iPhone|iPad|iOS/.test(userAgent)) os = "iOS";
  else if (/Android/.test(userAgent)) os = "Android";
  else if (/Linux/.test(userAgent)) os = "Linux";

  return `${browser} on ${os}`;
}

function formatDate(value: string): string {
  try {
    return new Date(value).toLocaleString();
  } catch {
    return value;
  }
}

export function SessionsTable({ userId, userName, sessions }: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [revokingId, setRevokingId] = useState<string | null>(null);

  const refresh = () => {
    startTransition(() => {
      router.refresh();
    });
  };

  const revokeOne = async (sessionId: string) => {
    setRevokingId(sessionId);
    try {
      const response = await fetch(
        `/api/admin/users/${userId}/sessions?sessionId=${encodeURIComponent(sessionId)}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(payload?.error ?? "Unable to revoke session.");
      }
      toast.success("Session revoked.");
      refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to revoke session.",
      );
    } finally {
      setRevokingId(null);
    }
  };

  const revokeAll = async () => {
    setRevokingId("__all__");
    try {
      const response = await fetch(`/api/admin/users/${userId}/sessions`, {
        method: "DELETE",
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;
        throw new Error(payload?.error ?? "Unable to revoke sessions.");
      }
      const data = (await response.json()) as { revokedCount: number };
      toast.success(
        `Revoked ${data.revokedCount} session${data.revokedCount === 1 ? "" : "s"}.`,
      );
      refresh();
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Unable to revoke sessions.",
      );
    } finally {
      setRevokingId(null);
    }
  };

  if (sessions.length === 0) {
    return (
      <Empty>
        <div className="flex flex-col items-center gap-2 py-8 text-center">
          <Smartphone
            className="h-8 w-8 text-muted-foreground"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-foreground">
            This user has no active sessions
          </p>
          <p className="text-xs text-muted-foreground">
            Sessions appear here once the user signs in.
          </p>
        </div>
      </Empty>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-end">
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              variant="destructive"
              type="button"
              disabled={isPending || revokingId !== null}
            >
              <AlertTriangle className="mr-2 h-4 w-4" aria-hidden="true" />
              Revoke all sessions
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>
                Revoke all sessions for {userName}?
              </AlertDialogTitle>
              <AlertDialogDescription>
                This signs the user out of every device and browser. They will
                need to authenticate again on their next request. This action
                cannot be undone.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={revokingId !== null}>
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={revokeAll}
                disabled={revokingId !== null}
              >
                {revokingId === "__all__"
                  ? "Revoking..."
                  : "Revoke all sessions"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Device</TableHead>
            <TableHead>IP Address</TableHead>
            <TableHead>Created</TableHead>
            <TableHead>Expires</TableHead>
            <TableHead className="text-right">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {sessions.map((session) => (
            <TableRow key={session.id} data-testid="session-row">
              <TableCell>
                <div className="flex items-center gap-2">
                  <Smartphone
                    className="h-4 w-4 text-muted-foreground"
                    aria-hidden="true"
                  />
                  <span>{describeDevice(session.userAgent)}</span>
                </div>
              </TableCell>
              <TableCell className="text-muted-foreground">
                {session.ipAddress ?? "—"}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {formatDate(session.createdAt)}
              </TableCell>
              <TableCell className="text-muted-foreground">
                {formatDate(session.expiresAt)}
              </TableCell>
              <TableCell className="text-right">
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      type="button"
                      disabled={isPending || revokingId !== null}
                    >
                      <LogOut className="mr-2 h-4 w-4" aria-hidden="true" />
                      Revoke
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Revoke this session?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Signs the user out from{" "}
                        {describeDevice(session.userAgent)}. The user will need
                        to authenticate again from that device.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel disabled={revokingId !== null}>
                        Cancel
                      </AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() => revokeOne(session.id)}
                        disabled={revokingId !== null}
                      >
                        {revokingId === session.id
                          ? "Revoking..."
                          : "Revoke session"}
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
