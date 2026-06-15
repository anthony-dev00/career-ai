import type { ReactNode } from "react";
import { wizardTokens } from "./tokens";

type Props = {
  title?: string;
  children: ReactNode;
};

export function WizardSideCard({ title, children }: Props) {
  return (
    <div
      className={`${wizardTokens.cardBg} ${wizardTokens.cardBorder} ${wizardTokens.cardRadius} ${wizardTokens.cardShadow} p-4 text-[13px]`}
    >
      {title && (
        <h4
          className={`mb-2 text-[13px] font-bold uppercase tracking-[0.06em] ${wizardTokens.textSecondary}`}
        >
          {title}
        </h4>
      )}
      {children}
    </div>
  );
}
