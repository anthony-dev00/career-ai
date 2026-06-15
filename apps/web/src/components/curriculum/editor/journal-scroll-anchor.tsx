"use client";

import * as React from "react";

type RegisterFn = (el: HTMLDivElement) => () => void;

const JournalScrollAnchorContext = React.createContext<RegisterFn | null>(null);

/**
 * Ensures at most one element receives `id="lesson-journal"` when multiple
 * journal widgets exist in the lesson body (for #lesson-journal deep links).
 */
export function JournalScrollAnchorProvider({
  lessonId,
  children,
}: {
  lessonId: string;
  children: React.ReactNode;
}) {
  const ownerRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    ownerRef.current = null;
  }, [lessonId]);

  const register = React.useCallback((el: HTMLDivElement) => {
    let claimed = false;
    if (!ownerRef.current) {
      ownerRef.current = el;
      el.id = "lesson-journal";
      el.classList.add("scroll-mt-24");
      claimed = true;
    }
    return () => {
      if (claimed && ownerRef.current === el) {
        el.removeAttribute("id");
        el.classList.remove("scroll-mt-24");
        ownerRef.current = null;
      }
    };
  }, []);

  return (
    <JournalScrollAnchorContext.Provider value={register}>
      {children}
    </JournalScrollAnchorContext.Provider>
  );
}

export function useLessonJournalScrollAnchor(): RegisterFn | null {
  return React.useContext(JournalScrollAnchorContext);
}
