"use client";

import type { PropsWithChildren } from "react";

// Register the CV module tour steps in the client bundle
import "@/lib/tour/modules/cv-steps";

export default function CVLayout({ children }: PropsWithChildren) {
  return <>{children}</>;
}
