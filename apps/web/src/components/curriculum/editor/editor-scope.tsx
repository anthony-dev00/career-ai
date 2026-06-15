"use client";

import { createContext, useContext, type ReactNode } from "react";

export type EditorScope =
  | {
      kind: "admin";
      lessonId: string;
      lessonTitle: string;
      lessonObjective: string | null;
    }
  | {
      kind: "class";
      classId: string;
      lessonId: string;
      lessonTitle: string;
      lessonObjective: string | null;
    };

const EditorScopeContext = createContext<EditorScope | null>(null);

export function EditorScopeProvider({
  scope,
  children,
}: {
  scope: EditorScope;
  children: ReactNode;
}) {
  return (
    <EditorScopeContext.Provider value={scope}>
      {children}
    </EditorScopeContext.Provider>
  );
}

export function useEditorScope(): EditorScope | null {
  return useContext(EditorScopeContext);
}

export function regenerateEndpoint(scope: EditorScope): string {
  if (scope.kind === "admin") {
    return `/api/admin/curriculum/lessons/${scope.lessonId}/regenerate-image`;
  }
  return `/api/curriculum/classes/${scope.classId}/lessons/${scope.lessonId}/regenerate-image`;
}
