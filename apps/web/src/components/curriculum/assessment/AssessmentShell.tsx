"use client";

import type { ReactNode } from "react";

interface AssessmentShellProps {
  compactNav?: ReactNode;
  main: ReactNode;
  side: ReactNode;
}

export function AssessmentShell({ compactNav, main, side }: AssessmentShellProps) {
  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_280px] lg:items-start">
      <div className="min-w-0 space-y-5">{main}</div>
      <aside className="hidden lg:block">{side}</aside>
      {compactNav ? <div className="lg:hidden">{compactNav}</div> : null}
    </div>
  );
}
