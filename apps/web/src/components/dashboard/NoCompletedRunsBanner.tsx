import Link from "next/link";
import { AlertCircle } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  CORE_EMPTY_MESSAGE,
  type ModuleKey,
  getModuleOverviewPolicy,
} from "@/lib/dashboard/module-overview-policy";

export interface NoCompletedRunsBannerProps {
  module: ModuleKey;
  ctaHref?: string;
  ctaLabel?: string;
}

export function NoCompletedRunsBanner({
  module,
  ctaHref,
  ctaLabel,
}: NoCompletedRunsBannerProps) {
  const policy = getModuleOverviewPolicy(module);

  return (
    <div className="rounded-[16px] border border-amber-200 bg-amber-50/80 p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-amber-800">
          <AlertCircle className="h-4 w-4" />
          <span>{CORE_EMPTY_MESSAGE}</span>
        </div>
        <Button
          asChild
          variant="outline"
          size="sm"
          className="rounded-lg border-amber-200 bg-white text-amber-900"
        >
          <Link href={ctaHref ?? policy.ctaHref}>{ctaLabel ?? policy.ctaLabel}</Link>
        </Button>
      </div>
    </div>
  );
}
