"use client";

import { ShieldOffIcon } from "lucide-react";

export function SuspensionBanner() {
  return (
    <div className="sticky top-0 z-50 flex items-center justify-center gap-2 border-b border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
      <ShieldOffIcon className="size-4 shrink-0" />
      <p>
        You are suspended from using the services. Contact your school admin for assistance.
      </p>
    </div>
  );
}
