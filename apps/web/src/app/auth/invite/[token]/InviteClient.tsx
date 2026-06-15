"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SsoProviderButton } from "@/components/auth/sso-provider-button";

type SsoConfigInfo = {
  id: string;
  provider: string;
  enforceSSO: boolean;
  passwordFallback: boolean;
};

type InviteClientProps = {
  token: string;
  email: string;
  name: string;
  organizationName: string;
  expiresAt: string;
  expired: boolean;
  revoked: boolean;
  ssoConfigs?: SsoConfigInfo[];
};

export function InviteClient({ token, email, name, organizationName, expiresAt, expired, revoked, ssoConfigs }: InviteClientProps) {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [resending, setResending] = useState(false);

  const hasSso = ssoConfigs && ssoConfigs.length > 0;
  const ssoOnly = hasSso && ssoConfigs.some((c) => c.enforceSSO && !c.passwordFallback);

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setSuccess(null);
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    const res = await fetch("/api/auth/invite", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, password }),
    });
    setLoading(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body?.error ?? "Unable to complete signup");
      return;
    }
    setSuccess("Account created. Redirecting…");
    router.replace("/dashboard");
  };

  const handleResend = async () => {
    setError(null);
    setSuccess(null);
    setResending(true);
    const res = await fetch("/api/auth/invite/resend", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    setResending(false);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      setError(body?.error ?? "Unable to resend invite");
      return;
    }
    setSuccess("A fresh link has been sent to your email.");
  };

  const expiryText = new Date(expiresAt).toLocaleString();

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 px-4">
      <Card className="w-full max-w-lg shadow-lg">
        <CardHeader>
          <CardTitle>Accept your invite</CardTitle>
          <CardDescription>
            {organizationName} invited {email}. Link expires on {expiryText}.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="text-sm text-muted-foreground">
            Name: <span className="font-medium text-foreground">{name}</span>
          </div>
          {revoked ? (
            <div className="rounded-md border border-red-200 bg-red-50 p-4">
              <p className="text-sm font-medium text-red-700">This invitation has been revoked</p>
              <p className="mt-1 text-sm text-red-600">
                An administrator has cancelled this invitation. Please contact your organization if you believe this is a mistake.
              </p>
            </div>
          ) : expired ? (
            <div className="space-y-4">
              <p className="text-sm text-red-500">This invite has expired. You can request a new link.</p>
              <Button onClick={handleResend} disabled={resending} className="w-full">
                {resending ? "Resending…" : "Resend invite"}
              </Button>
            </div>
          ) : (
            <>
              {hasSso && (
                <div className="space-y-3">
                  <p className="text-sm text-muted-foreground">
                    {ssoOnly
                      ? `${organizationName} requires single sign-on. Accept your invite using your organization account.`
                      : `${organizationName} supports single sign-on. You can accept with SSO or create a password.`}
                  </p>
                  {ssoConfigs!.map((config) => (
                    <SsoProviderButton
                      key={config.id}
                      provider={config.provider}
                      ssoConfigId={config.id}
                      variant="accept"
                    />
                  ))}
                </div>
              )}
              {hasSso && !ssoOnly && (
                <div className="flex items-center gap-4">
                  <span className="h-px flex-1 bg-border" />
                  <span className="text-xs text-muted-foreground">OR</span>
                  <span className="h-px flex-1 bg-border" />
                </div>
              )}
              {!ssoOnly && (
                <form className="space-y-4" onSubmit={handleSubmit}>
                  <div className="space-y-2">
                    <Label htmlFor="password">Create password</Label>
                    <Input
                      id="password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      minLength={8}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="confirm">Confirm password</Label>
                    <Input
                      id="confirm"
                      type="password"
                      value={confirm}
                      onChange={(e) => setConfirm(e.target.value)}
                      required
                      minLength={8}
                    />
                  </div>
                  {error && <p className="text-sm text-red-500">{error}</p>}
                  {success && <p className="text-sm text-green-600">{success}</p>}
                  <Button type="submit" className="w-full" disabled={loading}>
                    {loading ? "Creating account…" : "Create account"}
                  </Button>
                </form>
              )}
              {ssoOnly && error && <p className="text-sm text-red-500">{error}</p>}
              {ssoOnly && success && <p className="text-sm text-green-600">{success}</p>}
            </>
          )}
          {!expired && !revoked && (
            <p className="text-xs text-muted-foreground">
              By continuing you agree to the terms provided by your organization.
            </p>
          )}
          {error && expired && <p className="text-sm text-red-500">{error}</p>}
          {success && expired && <p className="text-sm text-green-600">{success}</p>}
        </CardContent>
      </Card>
    </div>
  );
}
