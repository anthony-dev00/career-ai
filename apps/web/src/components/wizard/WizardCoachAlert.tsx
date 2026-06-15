import type { ReactNode } from "react";
import { Sparkles } from "lucide-react";
import { wizardTokens } from "./tokens";

type Props = {
  title?: string;
  children: ReactNode;
};

export function WizardCoachAlert({ title = "Coach Tip", children }: Props) {
  return (
    <div
      className={`flex gap-3 rounded-md border border-neutral-200 border-l-4 border-l-[var(--color-blue-primary)] bg-blue-50 p-4 text-[13px] ${wizardTokens.textPrimary}`}
    >
      <span className={`shrink-0 ${wizardTokens.blueAccent}`}>
        <Sparkles className="h-5 w-5" />
      </span>
      <div>
        <h4 className="mb-1 text-[13px] font-bold">{title}</h4>
        <p className={wizardTokens.textSecondary}>{children}</p>
      </div>
    </div>
  );
}
