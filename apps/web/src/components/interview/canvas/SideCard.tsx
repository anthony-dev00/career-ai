import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type Props = {
  title: string;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
};

export function SideCard({ title, icon, children, className }: Props) {
  return (
    <section
      className={cn(
        "rounded-lg border border-border bg-card p-4 shadow-sm",
        className,
      )}
    >
      <header className="mb-2 flex items-center gap-2">
        {icon}
        <h3 className="text-[14px] font-bold tracking-[-0.2px] text-foreground">
          {title}
        </h3>
      </header>
      <div className="text-[13px] leading-relaxed text-muted-foreground">
        {children}
      </div>
    </section>
  );
}
