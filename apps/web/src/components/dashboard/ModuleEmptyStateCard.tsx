import Link from "next/link";
import { Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  CORE_EMPTY_MESSAGE,
  type ModuleKey,
  getModuleOverviewPolicy,
} from "@/lib/dashboard/module-overview-policy";

export interface ModuleEmptyStateCardProps {
  module: ModuleKey;
  title?: string;
  message?: string;
  ctaHref?: string;
  ctaLabel?: string;
}

export function ModuleEmptyStateCard({
  module,
  title,
  message,
  ctaHref,
  ctaLabel,
}: ModuleEmptyStateCardProps) {
  const policy = getModuleOverviewPolicy(module);

  const resolvedTitle = title ?? policy.emptyTitle;
  const resolvedMessage = message ?? CORE_EMPTY_MESSAGE;
  const resolvedHref = ctaHref ?? policy.ctaHref;
  const resolvedLabel = ctaLabel ?? policy.ctaLabel;

  return (
    <div className="rounded-[16px] border border-white/60 bg-white/80 p-8 shadow-sm">
      <div className="mx-auto max-w-2xl text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#e4e7fb] text-[#335dd3]">
          <Sparkles className="h-5 w-5" />
        </div>
        <h2 className="mt-4 text-xl font-semibold text-slate-900">{resolvedTitle}</h2>
        <p className="mt-2 text-sm text-slate-600">{resolvedMessage}</p>
        <Button
          asChild
          className="mt-6 rounded-lg bg-gradient-to-t from-[#1e3a8a] to-[#335dd3] text-white"
        >
          <Link href={resolvedHref}>{resolvedLabel}</Link>
        </Button>
      </div>
    </div>
  );
}
