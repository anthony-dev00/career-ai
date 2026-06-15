import { useCallback, useRef, useState } from "react";

export function useIntersectionObserver(options?: IntersectionObserverInit) {
  const [isVisible, setIsVisible] = useState(false);
  const observerRef = useRef<IntersectionObserver | null>(null);

  // Callback ref — fires when the node mounts or unmounts, so the observer
  // always attaches even if the element isn't available on the first render.
  const ref = useCallback(
    (node: HTMLDivElement | null) => {
      if (observerRef.current) {
        observerRef.current.disconnect();
        observerRef.current = null;
      }

      if (!node) return;

      // SSR / environments without IntersectionObserver — treat as visible immediately
      if (typeof window === "undefined" || !("IntersectionObserver" in window)) {
        setIsVisible(true);
        return;
      }

      observerRef.current = new IntersectionObserver(
        ([entry]) => {
          if (entry?.isIntersecting) {
            setIsVisible(true);
            observerRef.current?.disconnect();
          }
        },
        { rootMargin: "200px", ...options },
      );

      observerRef.current.observe(node);
    },
    // Serialize relevant options fields so the observer re-attaches if they change
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [options?.root, options?.rootMargin, options?.threshold],
  );

  return { ref, isVisible };
}
