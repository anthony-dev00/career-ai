"use client";

import { useState, useTransition } from "react";
import { Button, Pill, Spinner, View } from "@instructure/ui";
import { Lock, Users, Globe, Copy, Check, Share2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { updateShareSettings } from "@/lib/portfolio/actions";
import type { PortfolioSettings, PortfolioShareScope } from "@/lib/portfolio/types";
import { toast } from "sonner";
import { PortfolioCard, DashboardCardHeading } from "./portfolio-card-primitives";

const SCOPE_OPTIONS: {
  value: PortfolioShareScope;
  label: string;
  description: string;
  icon: React.ElementType;
  pillColor: "info" | "primary" | "success";
}[] = [
  {
    value: "private",
    label: "Private",
    description: "Only you can see this portfolio",
    icon: Lock,
    pillColor: "primary",
  },
  {
    value: "class_only",
    label: "Class Only",
    description: "Your teacher and classmates can view",
    icon: Users,
    pillColor: "info",
  },
  {
    value: "public",
    label: "Public Link",
    description: "Anyone with the link can view",
    icon: Globe,
    pillColor: "success",
  },
];

interface PortfolioShareSettingsProps {
  settings: PortfolioSettings;
  onScopeChange?: (scope: PortfolioShareScope) => void;
}

export function PortfolioShareSettings({ settings, onScopeChange }: PortfolioShareSettingsProps) {
  const [scope, setScope] = useState<PortfolioShareScope>(settings.shareScope);
  const [publicToken, setPublicToken] = useState<string | null>(settings.publicToken);
  const [copied, setCopied] = useState(false);
  const [isPending, startTransition] = useTransition();

  const handleScopeChange = (newScope: PortfolioShareScope) => {
    if (newScope === scope) return;
    startTransition(async () => {
      try {
        const result = await updateShareSettings(newScope);
        if (result.ok) {
          setScope(newScope);
          onScopeChange?.(newScope);
          if (result.publicToken) setPublicToken(result.publicToken);
          toast.success("Sharing settings updated");
        } else {
          toast.error("Failed to update settings");
        }
      } catch {
        toast.error("Failed to update settings");
      }
    });
  };

  const publicPath = publicToken ? `/p/${publicToken}` : null;

  const handleCopy = async () => {
    if (!publicPath) return;
    try {
      await navigator.clipboard.writeText(
        new URL(publicPath, window.location.origin).toString()
      );
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Failed to copy link");
    }
  };

  return (
    <PortfolioCard>
      <DashboardCardHeading icon={Share2} title="Sharing" />

      <View as="div" padding="medium" className="space-y-2">
        {SCOPE_OPTIONS.map((opt) => {
          const Icon = opt.icon;
          const isActive = scope === opt.value;

          return (
            <button
              key={opt.value}
              disabled={isPending}
              onClick={() => handleScopeChange(opt.value)}
              className={cn(
                "w-full flex items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors",
                isActive
                  ? "bg-(--color-blue-primary)/10 ring-1 ring-(--color-blue-primary)/30"
                  : "bg-slate-50 hover:bg-slate-100",
                isPending && "cursor-not-allowed opacity-60"
              )}
            >
              <div
                className={cn(
                  "rounded-lg p-1.5 shrink-0",
                  isActive
                    ? "bg-(--color-blue-primary) text-white"
                    : "bg-slate-200 text-slate-500"
                )}
              >
                <Icon className="h-3.5 w-3.5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[14px] font-medium text-slate-700">
                    {opt.label}
                  </span>
                  {isActive && !isPending && (
                    <Pill color={opt.pillColor}>Active</Pill>
                  )}
                  {isPending && isActive && (
                    <Spinner size="x-small" renderTitle="Saving" />
                  )}
                </div>
                <p className="text-[12px] text-slate-500">{opt.description}</p>
              </div>
            </button>
          );
        })}

        {scope === "public" && publicPath && (
          <div className="mt-3 rounded-lg bg-slate-50 border border-slate-200 p-3">
            <p className="text-[12px] font-medium text-slate-500 mb-2">
              Shareable link
            </p>
            <div className="flex items-center gap-2">
              <code className="text-[12px] flex-1 truncate text-slate-700">
                {publicPath}
              </code>
              <Button
                size="small"
                color="secondary"
                onClick={handleCopy}
                aria-label={copied ? "Link copied" : "Copy link"}
                renderIcon={
                  copied ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )
                }
              />
            </div>
          </div>
        )}
      </View>
    </PortfolioCard>
  );
}
