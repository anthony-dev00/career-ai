import type { AiEditContextValue } from "@/components/curriculum/editor/ai-edit-context";

export type EditorTarget =
  | { kind: "master"; docId: string }
  | { kind: "branch"; docId: string; branchId: string }
  | { kind: "class"; classId: string; lessonId: string }
  | { kind: "org"; classId: string; lessonId: string };

export interface EditorMetadata {
  title: string;
  subtitle?: string | null;
  /** Back-link label + href. */
  back?: { label: string; href: string };
}

export interface CurriculumDocEditorShellProps {
  target: EditorTarget;
  metadata: EditorMetadata;
  initialContent: unknown[];
  /** Bound to <CurriculumEditor aiEdit=...>. */
  aiEdit?: AiEditContextValue;
  /** Optional sidebar slot (lesson details, vocab, etc.) rendered above the editor. */
  headerSlot?: React.ReactNode;
  /** Optional extra toolbar buttons (e.g. Export PDF). */
  extraActions?: React.ReactNode;
  /** When provided, the shell uses this to build the PATCH body. Parents
   *  can splice extra fields (title, objective, etc.) into the same save. */
  buildSavePayload?: (content: unknown[]) => Record<string, unknown>;
}
