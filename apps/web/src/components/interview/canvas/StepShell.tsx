import type { ReactNode } from "react";

type Props = {
  compactStepList?: ReactNode;
  header: ReactNode;
  main: ReactNode;
  side: ReactNode;
  nav: ReactNode;
};

export function StepShell({
  compactStepList,
  header,
  main,
  side,
  nav,
}: Props) {
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-col gap-5">
        {compactStepList && (
          <div className="xl:hidden">{compactStepList}</div>
        )}
        <div className="flex-1 grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-stretch">
          <div className="flex min-w-0 flex-col gap-5">
            {header}
            {main}
          </div>
          <aside className="hidden flex-col gap-4 xl:flex">
            {side}
          </aside>
        </div>
      </div>
      <div className="mt-auto -mx-4 md:-mx-8 lg:-mx-10">{nav}</div>
    </div>
  );
}
