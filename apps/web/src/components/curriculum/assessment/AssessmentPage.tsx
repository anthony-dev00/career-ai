"use client";

import type { ReactNode } from "react";
import { View } from "@instructure/ui";
import { cn } from "@/lib/utils";

interface AssessmentPageProps {
  children: ReactNode;
  className?: string;
  width?: "narrow" | "wide" | "full";
}

const WIDTH_CLASS: Record<NonNullable<AssessmentPageProps["width"]>, string> = {
  narrow: "max-w-3xl",
  wide: "max-w-screen-2xl",
  full: "max-w-none",
};

export function AssessmentPage({
  children,
  className,
  width = "wide",
}: AssessmentPageProps) {
  return (
    <View
      as="main"
      background="secondary"
      minHeight="100vh"
      padding="medium small"
      className={className}
    >
      <div className={cn("mx-auto flex flex-col gap-5", WIDTH_CLASS[width])}>
        {children}
      </div>
    </View>
  );
}
