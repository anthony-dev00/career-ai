"use client";

import { useState } from "react";
import { Link2Icon, XIcon } from "lucide-react";
import { providerLabel } from "@/lib/sso/provider-paths";

interface SsoLinkingBannerProps {
  ssoEnabled: boolean;
  enforceSSO: boolean;
  hasLinkedIdentity: boolean;
  configs: { id: string; provider: string }[];
}

const DISMISS_KEY = "sso-linking-banner-dismissed";

// sessionStorage throws in some privacy/incognito modes. Wrap every access so
// the banner renders safely even when storage is unavailable.
function readDismissed(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(DISMISS_KEY) === "true";
  } catch {
    return false;
  }
}

function writeDismissed() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(DISMISS_KEY, "true");
  } catch {
    // ignore — dismissal is best-effort
  }
}

export function SsoLinkingBanner({
  ssoEnabled,
  enforceSSO,
  hasLinkedIdentity,
  configs,
}: SsoLinkingBannerProps) {
  const [dismissed, setDismissed] = useState(readDismissed);

  // Don't show if SSO not enabled, user already linked, or dismissed (and not enforced)
  if (!ssoEnabled || hasLinkedIdentity) return null;
  if (dismissed && !enforceSSO) return null;

  const handleDismiss = () => {
    writeDismissed();
    setDismissed(true);
  };

  const linkHref =
    configs.length === 1
      ? `/api/user/sso/link?ssoConfigId=${configs[0].id}`
      : "/api/user/sso/link";

  const providerName =
    configs.length === 1 ? providerLabel(configs[0].provider) : "SSO";

  return (
    <div className="sticky top-0 z-50 flex items-center justify-center gap-2 border-b border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
      <Link2Icon className="size-4 shrink-0" />
      <p>
        Your organization has enabled SSO.{" "}
        <a
          href={linkHref}
          className="font-semibold underline underline-offset-2 hover:text-blue-700"
        >
          Link {providerName}
        </a>{" "}
        for seamless login.
      </p>
      {!enforceSSO && (
        <button
          type="button"
          onClick={handleDismiss}
          className="ml-auto rounded-md p-1 hover:bg-blue-100"
          aria-label="Dismiss"
        >
          <XIcon className="size-4" />
        </button>
      )}
    </div>
  );
}
