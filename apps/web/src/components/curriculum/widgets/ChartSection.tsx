"use client";

import * as React from "react";
import { View } from "@instructure/ui";
import { useIntersectionObserver } from "@/hooks/use-intersection-observer";

/**
 * Defers rendering children until the section scrolls into the viewport.
 * Prevents Recharts chunks from loading until the chart is actually visible.
 */
export function ChartSection({
  children,
  skeletonClassName = "h-40 w-full rounded-lg",
}: {
  children: React.ReactNode;
  /** @deprecated Kept for backwards compat; the placeholder is now an InstUI View. */
  skeletonClassName?: string;
}) {
  const { ref, isVisible } = useIntersectionObserver();
  return (
    <div ref={ref}>
      {isVisible ? (
        children
      ) : (
        <div className={skeletonClassName}>
          <View
            as="div"
            background="secondary"
            borderRadius="medium"
            height="100%"
            width="100%"
          />
        </div>
      )}
    </div>
  );
}
