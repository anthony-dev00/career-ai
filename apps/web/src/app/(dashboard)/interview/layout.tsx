"use client";

import type { PropsWithChildren } from "react";

// Register the AI Interview module tour steps in the client bundle
import "@/lib/tour/modules/interview-steps";

export default function InterviewLayout({ children }: PropsWithChildren) {
  return <>{children}</>;
}
