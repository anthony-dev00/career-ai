import type { ReactNode } from "react";

type Props = {
  compactStepList?: ReactNode;
  header: ReactNode;
  main: ReactNode;
  side: ReactNode;
  nav: ReactNode;
};

export function WizardShell({ compactStepList, header, main, side, nav }: Props) {
  return (
    <div className="flex flex-col gap-2 px-1 pb-1">
      {compactStepList && <div className="lg:hidden">{compactStepList}</div>}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_260px] lg:items-start">
        <div className="flex min-w-0 flex-col gap-2.5">
          {header}
          {main}
          {nav}
        </div>
        <aside className="hidden flex-col gap-2.5 lg:flex">{side}</aside>
      </div>
    </div>
  );
}
