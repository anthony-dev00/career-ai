"use client";

import { useEffect, useRef } from "react";
import { Plate, PlateContent, usePlateEditor } from "platejs/react";
import type { Value } from "platejs";
import { cn } from "@/lib/utils";
import {
  curriculumPlugins,
  studentCurriculumPlugins,
  isValidPlateRoot,
  normalizePlateValue,
} from "./plate-config";

interface CurriculumViewerProps {
  content: unknown[];
  className?: string;
  /** "student" swaps in Canvas/InstUI-styled element renderers */
  variant?: "default" | "student";
}

function EmptyState() {
  return (
    <p className="text-sm text-muted-foreground italic">
      No content yet.
    </p>
  );
}

export function CurriculumViewer({ content, className, variant = "default" }: CurriculumViewerProps) {
  const plugins = variant === "student" ? studentCurriculumPlugins : curriculumPlugins;

  // Bail to EmptyState for malformed/empty roots — see
  // `isValidPlateRoot` in plate-config for the full rationale. Read-only
  // consumers don't need a placeholder tree; showing nothing is correct.
  const safeContent = isValidPlateRoot(content) ? content : null;

  // `normalizePlateValue` does two things we need:
  //   - deep-clones valid roots so two viewers sharing the same props
  //     reference don't alias Slate's `NODE_TO_PARENT` WeakMap, and
  //   - returns a fresh empty paragraph for the unreachable-but-safe
  //     fallback path (we return `<EmptyState />` below when `safeContent`
  //     is null, but `usePlateEditor` still gets called unconditionally).
  const editor = usePlateEditor({
    plugins,
    value: normalizePlateValue(safeContent) as Value,
  });

  // When the consumer passes a new `content` prop (e.g. LessonViewClient
  // swaps the active tab's content slice), we used to re-key the entire
  // <CurriculumViewer> which forced Plate to throw away the editor and
  // re-normalize the whole tree. For long lessons (50-min IDD lessons
  // run to several thousand nodes) that meant a noticeable hitch on
  // every tab click. Instead, sync the editor's value imperatively: the
  // editor instance is preserved, and Slate only diff-updates the
  // subtree that actually changed.
  //
  // We track the *reference identity* of the last applied content. The
  // parent already memoises `viewerContent`, so identity-equal content
  // skips the sync entirely.
  const lastAppliedContentRef = useRef<unknown[] | null>(null);
  useEffect(() => {
    if (!safeContent) return;
    if (lastAppliedContentRef.current === safeContent) return;
    lastAppliedContentRef.current = safeContent;
    const nextValue = normalizePlateValue(safeContent) as Value;
    editor.tf.setValue(nextValue);
  }, [editor, safeContent]);

  if (!safeContent) {
    return <EmptyState />;
  }

  const studentCanvasBody =
    variant === "student"
      ? cn(
          "max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8",
          // Comfortable reading rhythm. InstUI / nested Slate nodes still use <p>.
          "[&_p]:text-foreground [&_p]:text-[1.05rem] sm:[&_p]:text-[1.0625rem] [&_p]:leading-8 [&_p]:mb-5 [&_p:last-child]:mb-0",
          "[&_blockquote]:my-6",
          // Canvas-style numbered ribbon on every h2. CSS counters give us a
          // "1.", "2.", "3." numbering that mirrors the In-This-Lesson TOC,
          // without needing to mutate the authored Plate tree.
          "[counter-reset:thorne-h2]",
          // Section accent bar + numbered bubble + bigger top margin so each
          // section feels like its own block instead of a flat heading.
          "[&_h2]:relative [&_h2]:flex [&_h2]:items-center [&_h2]:gap-3",
          "[&_h2]:mt-12 [&_h2]:mb-5 [&_h2]:pl-4 [&_h2]:border-l-[3px] [&_h2]:border-[#0056D2]",
          "[&_h2]:before:[counter-increment:thorne-h2]",
          "[&_h2]:before:content-[counter(thorne-h2)]",
          "[&_h2]:before:inline-flex [&_h2]:before:items-center [&_h2]:before:justify-center",
          "[&_h2]:before:w-7 [&_h2]:before:h-7 [&_h2]:before:rounded-full",
          "[&_h2]:before:bg-[#0056D2] [&_h2]:before:text-white",
          "[&_h2]:before:font-bold [&_h2]:before:text-[13px]",
          "[&_h2]:before:mr-2 [&_h2]:before:shrink-0",
          // Tables get a colored header band so they read as data, not text.
          "[&_table]:my-6 [&_table]:w-full",
          "[&_table_th]:bg-[#EAF3FA] [&_table_th]:text-[#2D3B45]",
          "[&_table_th]:uppercase [&_table_th]:tracking-wide [&_table_th]:text-[12px]",
          // Canvas-blue links across the lesson body — overrides the generic
          // `[&_a]:text-primary` set below for the student variant only. Hover
          // darkens slightly so the affordance is obvious.
          "[&_a]:!text-[#0070D2] hover:[&_a]:!text-[#005AB5]",
          "[&_a]:underline [&_a]:underline-offset-[3px] [&_a]:decoration-[1.5px]",
          // `display: flow-root` creates a block-formatting context that
          // *contains* the right-floated `<figure>` images. Without this the
          // last image in the lesson would escape the lesson card and float
          // into the bottom-nav region.
          "[display:flow-root]",
          // When a `<figure>` is the very last child of the body, the right
          // float looks orphaned (the card "ends" above it). For trailing
          // images, drop the float and center the figure so it reads as a
          // chapter-end illustration instead of dangling.
          "[&_>figure:last-child]:!float-none [&_>figure:last-child]:!mx-auto [&_>figure:last-child]:!my-6",
        )
      : undefined;

  // Pass `readOnly` to <Plate> AND <PlateContent>:
  //   - PlateContent.readOnly disables editing on the slate-react surface
  //   - Plate.readOnly writes the flag into the Plate store so
  //     `useEditorReadOnly()` returns true inside element renderers.
  //     Without this, every element thinks it's in edit mode and shows
  //     inspector strips / delete buttons / hover toolbars.
  return (
    <Plate editor={editor} readOnly>
      <PlateContent
        readOnly
        data-testid={variant === "student" ? "curriculum-viewer-student" : undefined}
        className={cn(
          "focus:outline-none",
          "[&_h1]:text-2xl [&_h1]:font-bold [&_h1]:text-foreground [&_h1]:mt-6 [&_h1]:mb-3",
          "[&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-foreground [&_h2]:mt-5 [&_h2]:mb-2",
          "[&_h3]:text-lg [&_h3]:font-medium [&_h3]:text-foreground [&_h3]:mt-4 [&_h3]:mb-2",
          variant === "default" && [
            "[&_p]:text-foreground [&_p]:leading-7 [&_p]:mb-3",
            "[&_ul]:list-disc [&_ul]:pl-6 [&_ul]:mb-3",
            "[&_ol]:list-decimal [&_ol]:pl-6 [&_ol]:mb-3",
          ],
          variant === "student" && [
            "[&_ul]:list-disc [&_ul]:pl-7 [&_ul]:mb-5 [&_ul]:text-[1.05rem] [&_ul]:leading-8",
            "[&_ol]:list-decimal [&_ol]:pl-7 [&_ol]:mb-5 [&_ol]:text-[1.05rem] [&_ol]:leading-8",
            "[&_li]:mb-2",
          ],
          variant === "default" && "[&_li]:mb-1",
          "[&_strong]:font-semibold",
          "[&_em]:italic",
          "[&_a]:text-primary [&_a]:underline [&_a]:underline-offset-4",
          "[&_iframe]:w-full [&_iframe]:aspect-video [&_iframe]:rounded-md [&_iframe]:my-4",
          "[&_img]:max-w-full [&_img]:rounded-md [&_img]:my-6",
          studentCanvasBody,
          className,
        )}
      />
    </Plate>
  );
}

export default CurriculumViewer;
