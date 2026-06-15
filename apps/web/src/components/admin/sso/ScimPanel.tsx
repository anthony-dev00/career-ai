"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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

/**
 * SCIM admin panel — wired to @better-auth/scim's HTTP surface:
 *   - GET  /api/auth/scim/list-provider-connections
 *   - POST /api/auth/scim/generate-token { providerId, organizationId? }
 *   - POST /api/auth/scim/delete-provider-connection { providerId }
 *
 * Token-issuance is one-shot: the bearer token is returned in plaintext
 * exactly once and is never retrievable afterwards. Re-issuing rotates it.
 */

type ProviderConnection = {
  id: string;
  providerId: string;
  organizationId: string | null;
};

type SsoProviderRow = {
  id: string;
  provider:
    | "GOOGLE_OIDC"
    | "MICROSOFT_OIDC"
    | "OKTA_OIDC"
    | "GENERIC_SAML"
    | "CLEVER"
    | "CLASSLINK";
};

interface ScimPanelProps {
  organizationId: string;
  /** SsoConfig rows in scope; the ScimPanel can mint a SCIM token bound to any one of them. */
  configs: SsoProviderRow[];
  /** Existing scim provider connections (already fetched server-side). */
  connections: ProviderConnection[];
}

const PROVIDER_LABELS: Record<SsoProviderRow["provider"], string> = {
  GOOGLE_OIDC: "Google (OIDC)",
  MICROSOFT_OIDC: "Microsoft (OIDC)",
  OKTA_OIDC: "Okta (OIDC)",
  GENERIC_SAML: "Generic SAML",
  CLEVER: "Clever",
  CLASSLINK: "ClassLink",
};

const AUTH_BASE = "/api/auth";

export function ScimPanel({ organizationId, configs, connections }: ScimPanelProps) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [issuedToken, setIssuedToken] = useState<{
    providerId: string;
    token: string;
  } | null>(null);

  async function generateToken(providerId: string) {
    setError(null);
    setBusyId(providerId);
    try {
      const res = await fetch(`${AUTH_BASE}/scim/generate-token`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ providerId, organizationId }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as
          | { message?: string; error?: string }
          | null;
        throw new Error(
          body?.message ?? body?.error ?? `Token generation failed (${res.status})`,
        );
      }
      const body = (await res.json()) as { scimToken: string };
      setIssuedToken({ providerId, token: body.scimToken });
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setBusyId(null);
    }
  }

  async function deleteConnection(providerId: string) {
    setError(null);
    setBusyId(providerId);
    try {
      const res = await fetch(`${AUTH_BASE}/scim/delete-provider-connection`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ providerId }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as
          | { message?: string }
          | null;
        throw new Error(
          body?.message ?? `Delete failed (${res.status})`,
        );
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
    } finally {
      setBusyId(null);
    }
  }

  const connectionsByProvider = new Map<string, ProviderConnection>();
  for (const conn of connections) {
    connectionsByProvider.set(conn.providerId, conn);
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>SCIM provisioning</CardTitle>
          <CardDescription>
            Mint a SCIM bearer token for an SSO provider. The IdP uses the
            token to push user create / update / delete events to ThorneAI
            via the SCIM 2.0 endpoints.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {error ? (
            <div className="rounded-md bg-red-50 p-3 text-sm text-red-700">
              {error}
            </div>
          ) : null}

          {issuedToken ? (
            <div className="rounded-md bg-green-50 p-3">
              <p className="text-sm font-medium text-green-900">
                SCIM token generated for provider {issuedToken.providerId}
              </p>
              <p className="mt-1 text-xs text-green-800">
                Copy this token now — it will not be shown again. Past tokens
                are stored as a SHA-256 hash and cannot be recovered.
              </p>
              <pre className="mt-2 overflow-x-auto rounded bg-white p-2 font-mono text-xs">
                {issuedToken.token}
              </pre>
            </div>
          ) : null}

          {configs.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No SSO providers configured. Add an SSO provider before
              generating a SCIM token.
            </p>
          ) : (
            <ul className="space-y-3">
              {configs.map((cfg) => {
                const connection = connectionsByProvider.get(cfg.id);
                return (
                  <li
                    key={cfg.id}
                    className="flex items-center justify-between rounded-md border p-3"
                  >
                    <div>
                      <p className="font-medium">
                        {PROVIDER_LABELS[cfg.provider] ?? cfg.provider}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        providerId: <code>{cfg.id}</code>
                      </p>
                      <div className="mt-1">
                        {connection ? (
                          <Badge variant="default">Token issued</Badge>
                        ) : (
                          <Badge variant="outline">No token</Badge>
                        )}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="default"
                        size="sm"
                        onClick={() => generateToken(cfg.id)}
                        disabled={busyId === cfg.id}
                      >
                        {connection ? "Rotate token" : "Generate token"}
                      </Button>
                      {connection ? (
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="destructive" size="sm">
                              Delete
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete SCIM connection?</AlertDialogTitle>
                              <AlertDialogDescription>
                                The IdP will receive 401s on its next sync. You
                                can re-mint a token at any time.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction
                                onClick={() => deleteConnection(cfg.id)}
                              >
                                Delete
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
