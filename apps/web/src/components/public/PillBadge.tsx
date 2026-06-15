import { Sparkles } from "lucide-react";

export function PillBadge({
  children,
  variant = "default",
}: {
  children: React.ReactNode;
  variant?: "default" | "hero";
}) {
  if (variant === "hero") {
    return (
      <div className="inline-flex items-center gap-2 rounded-full border border-white/35 bg-white px-4 py-2 shadow-sm">
        <Sparkles
          className="h-4 w-4 shrink-0 text-(--marketing-blue-700)"
          strokeWidth={2}
          aria-hidden
        />
        <span className="text-sm font-medium leading-5 text-(--marketing-blue-700)">
          {children}
        </span>
      </div>
    );
  }
  return (
    <div className="inline-flex items-center gap-2 rounded-3xl border border-(--marketing-border) bg-(--marketing-blue-50) px-4 py-2">
      <div className="h-4 w-4 rounded-full bg-linear-to-t from-(--marketing-blue-700) to-(--marketing-blue-900)" />
      <span className="bg-linear-to-t from-(--marketing-blue-700) to-(--marketing-blue-900) bg-clip-text text-sm font-normal leading-5 text-transparent">
        {children}
      </span>
    </div>
  );
}
