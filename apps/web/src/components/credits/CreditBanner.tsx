"use client";

import { useCredits } from "@/hooks/useCredits";

type CreditBannerProps = {
  className?: string;
};

export function CreditBanner({ className }: CreditBannerProps) {
  const { creditSummary } = useCredits();

  if (!creditSummary) return null;

  const { organizationExpired, userDecommissioned } = creditSummary.flags;

  if (!organizationExpired && !userDecommissioned) {
    return null;
  }

  return (
    <div className={`rounded-md border p-3 text-sm ${className ?? ""}`}>
      {organizationExpired && (
        <p className="font-medium text-red-600">
          Your subscription has ended. Contact your organization to renew
          access.
        </p>
      )}
      {userDecommissioned && (
        <p className="mt-1 text-amber-700">
          You are decommissioned and will not receive future token refreshes.
        </p>
      )}
    </div>
  );
}
