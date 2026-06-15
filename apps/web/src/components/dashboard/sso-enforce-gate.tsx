"use client";

import { ShieldAlertIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { providerLabel } from "@/lib/sso/provider-paths";

interface SsoEnforceGateProps {
  configs: { id: string; provider: string }[];
}

export function SsoEnforceGate({ configs }: SsoEnforceGateProps) {
  const linkHref =
    configs.length === 1
      ? `/api/user/sso/link?ssoConfigId=${configs[0].id}`
      : "/api/user/sso/link";

  const providerName =
    configs.length === 1 ? providerLabel(configs[0].provider) : "SSO";

  return (
    <div className="flex min-h-[60vh] items-center justify-center p-8">
      <Card className="max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-2 flex size-12 items-center justify-center rounded-full bg-amber-100">
            <ShieldAlertIcon className="size-6 text-amber-600" />
          </div>
          <CardTitle>SSO Linking Required</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 text-center">
          <p className="text-sm text-muted-foreground">
            Your organization requires you to link your account with{" "}
            {providerName} before accessing the dashboard. This is a one-time
            step.
          </p>
          <Button asChild className="w-full">
            <a href={linkHref}>Link {providerName} Account</a>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
