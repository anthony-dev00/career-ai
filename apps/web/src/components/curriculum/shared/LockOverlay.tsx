import { Lock } from "lucide-react";
import { cn } from "@/lib/utils";

interface LockOverlayProps {
  message?: string;
  className?: string;
}

export function LockOverlay({
  message = "Locked",
  className,
}: LockOverlayProps) {
  return (
    <div
      className={cn(
        "absolute inset-0 z-10 flex flex-col items-center justify-center gap-2",
        "rounded-[inherit] bg-white/60 backdrop-blur-[1px]",
        className,
      )}
    >
      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted shadow-sm">
        <Lock className="h-4 w-4 text-muted-foreground" />
      </div>
      <span className="text-sm font-medium text-muted-foreground">{message}</span>
    </div>
  );
}
