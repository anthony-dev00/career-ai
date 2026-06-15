"use client";

import { useEffect, useState } from "react";
import { signOut } from "@/lib/auth/client";

interface SignOutRedirectProps {
  callbackUrl: string;
}

export function SignOutRedirect({ callbackUrl }: SignOutRedirectProps) {
  const [started, setStarted] = useState(false);

  useEffect(() => {
    if (started) return;
    setStarted(true);
    void signOut({ callbackUrl });
  }, [callbackUrl, started]);

  return (
    <div className="flex h-screen flex-col items-center justify-center gap-2 text-sm text-muted-foreground">
      <p>Signing you out…</p>
      <p className="text-xs">Hang tight, redirecting.</p>
    </div>
  );
}
