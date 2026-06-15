"use client";

import { AlertTriangleIcon } from "lucide-react";

interface ContractExpiryBannerProps {
  expiredDate: string;
}

export function ContractExpiryBanner({ expiredDate }: ContractExpiryBannerProps) {
  const formatted = new Date(expiredDate).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div className="sticky top-0 z-50 flex items-center justify-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
      <AlertTriangleIcon className="size-4 shrink-0" />
      <p>
        Your organization&apos;s subscription ended on {formatted}. Contact your
        organization administrator to renew access.
      </p>
    </div>
  );
}
